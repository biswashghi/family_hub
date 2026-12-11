import { createHash, randomBytes, randomUUID } from "node:crypto";

const HOUR = 3600000;
const DAY = 24 * HOUR;
const REFRESH = 5 * 60000;
const hash = (token) => createHash("sha256").update(token).digest("hex");

export function parseCookies(header = "") {
  const cookies = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 1) continue;
    try {
      cookies[decodeURIComponent(part.slice(0, index).trim())] =
        decodeURIComponent(part.slice(index + 1));
    } catch {
      // Ignore malformed cookies, including unrelated cookies from other apps.
    }
  }
  return cookies;
}

function deviceName(agent = "") {
  const browser = /Edg/.test(agent)
    ? "Edge"
    : /Firefox|FxiOS/.test(agent)
      ? "Firefox"
      : /Chrome|CriOS/.test(agent)
        ? "Chrome"
        : /Safari/.test(agent)
          ? "Safari"
          : "Browser";
  const platform = [
    "iPhone",
    "iPad",
    "Android",
    "Windows",
    "Macintosh",
    "Linux",
  ].find((os) => agent.includes(os));
  return platform
    ? browser + " on " + (platform === "Macintosh" ? "Mac" : platform)
    : browser;
}

export function createSessionManager({
  db,
  cookieName,
  secure = false,
  now = Date.now,
}) {
  const readToken = (req) => parseCookies(req.headers.cookie)[cookieName];
  const find = db.prepare(`SELECT s.*, u.username FROM auth_sessions s
    LEFT JOIN auth_users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?`);
  const remove = db.prepare("DELETE FROM auth_sessions WHERE token_hash = ?");
  const prune = db.prepare("DELETE FROM auth_sessions WHERE expires_at <= ?");
  const touch = db.prepare(
    "UPDATE auth_sessions SET last_seen = ?, expires_at = ? WHERE id = ?",
  );
  const insert = db.prepare(`INSERT INTO auth_sessions
    (id, token_hash, user_id, device, remembered, created_at, last_seen, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  const list =
    db.prepare(`SELECT id, device, remembered, last_seen FROM auth_sessions
    WHERE user_id = ? AND expires_at > ? ORDER BY last_seen DESC`);

  function cookie(res, token, seconds) {
    const age = seconds === undefined ? "" : "; Max-Age=" + seconds;
    res.setHeader(
      "Set-Cookie",
      cookieName +
        "=" +
        token +
        "; HttpOnly; Path=/; SameSite=Lax" +
        (secure ? "; Secure" : "") +
        age,
    );
  }

  function clearSession(req) {
    const token = readToken(req);
    if (token) remove.run(hash(token));
  }

  function start(req, res, userId) {
    const time = now();
    const remembered = userId !== null && req.body?.remember === true;
    const lifetime =
      userId === null ? 2 * HOUR : remembered ? 90 * DAY : 12 * HOUR;
    const token = randomBytes(32).toString("hex");
    prune.run(time);
    clearSession(req);
    insert.run(
      randomUUID(),
      hash(token),
      userId,
      deviceName(req.headers["user-agent"]),
      Number(remembered),
      time,
      time,
      time + lifetime,
    );
    cookie(res, token, remembered ? lifetime / 1000 : undefined);
  }

  function sessionFromRequest(req, res) {
    const token = readToken(req);
    if (!token) return null;
    const time = now();
    const row = find.get(hash(token), time);
    if (!row || (row.user_id !== null && !row.username)) return null;
    if (time - row.last_seen >= REFRESH) {
      const expiry = row.remembered
        ? Math.min(time + 90 * DAY, row.created_at + 365 * DAY)
        : row.expires_at;
      touch.run(time, expiry, row.id);
      if (row.remembered) cookie(res, token, Math.ceil((expiry - time) / 1000));
    }
    return {
      id: row.id,
      userId: row.user_id,
      username: row.username ?? "demo_guest",
      demo: row.user_id === null,
    };
  }

  return {
    start,
    sessionFromRequest,
    clearSession,
    clearSessionCookie: (res) => cookie(res, "", 0),
    requireAuth(req, res, next) {
      req.user = sessionFromRequest(req, res);
      if (!req.user)
        return res.status(401).json({ error: "authentication required" });
      next();
    },
    isDemoRequest: (req) => req.user.demo,
    devices(user) {
      return list.all(user.userId, now()).map((row) => ({
        id: row.id,
        device: row.device,
        current: row.id === user.id,
        remembered: !!row.remembered,
        lastSeen: row.last_seen,
      }));
    },
    revoke(user, id) {
      db.prepare("DELETE FROM auth_sessions WHERE user_id = ? AND id = ?").run(
        user.userId,
        id,
      );
    },
    revokeAll(user) {
      db.prepare("DELETE FROM auth_sessions WHERE user_id = ?").run(
        user.userId,
      );
    },
  };
}
