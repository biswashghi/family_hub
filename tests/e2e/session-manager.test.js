import test from "node:test";
import assert from "node:assert/strict";
import {
  createSessionManager,
  parseCookies,
} from "../../server/auth/session-manager.js";
import { openDatabase } from "../../server/db/database.js";
import { initializeDatabase } from "../../server/db/initialize.js";

const DAY = 86400000;

function fixture(t) {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  initializeDatabase({ db, seedDemoData: false });
  db.exec(
    "INSERT INTO auth_users(id,username,password_hash) VALUES ('1','owner','hash'), ('2','other','hash')",
  );
  let time = 0;
  const manager = createSessionManager({
    db,
    cookieName: "sid",
    secure: true,
    now: () => time,
  });
  const res = {
    setHeader(name, value) {
      assert.equal(name, "Set-Cookie");
      this.cookie = value;
    },
  };
  function start(remember, user = "1") {
    manager.start({ headers: {}, body: { remember } }, res, user);
    return { headers: { cookie: res.cookie.split(";")[0] } };
  }
  function read(req, day) {
    time = day * DAY;
    return manager.sessionFromRequest(req, res);
  }
  return { db, res, start, read, manager };
}

test("remembered cookies renew on activity until the one-year cap", (t) => {
  const { start, read, res, db } = fixture(t);
  const req = start(true);
  assert.match(
    res.cookie,
    /; HttpOnly; Path=\/; SameSite=Lax; Secure; Max-Age=7776000$/,
  );
  const token = parseCookies(req.headers.cookie).sid;
  assert.ok(
    !JSON.stringify(db.prepare("SELECT * FROM auth_sessions").all()).includes(
      token,
    ),
  );
  for (const day of [80, 160, 240, 320, 364])
    assert.equal(read(req, day).username, "owner");
  assert.match(res.cookie, /Max-Age=86400$/);
  assert.equal(read(req, 365), null);
});

test("idle expiry, temporary sessions, demo isolation and password revocation", (t) => {
  const { start, read, manager, db, res } = fixture(t);
  const remembered = start(true);
  const temporary = start(false);
  assert.doesNotMatch(res.cookie, /Max-Age/);
  const demo = start(true, null);
  assert.doesNotMatch(res.cookie, /Max-Age/);
  assert.equal(read(demo, 0).demo, true);
  assert.equal(read(demo, 2 / 24), null);
  assert.equal(read(temporary, 0.5), null);
  assert.equal(read(remembered, 90), null);
  const first = start(true);
  const other = start(true, "2");
  const user = read(first, 90);
  assert.equal(manager.devices(user).length, 1);
  manager.revoke(user, read(other, 90).id);
  manager.revokeAll(user);
  assert.equal(read(first, 90), null);
  assert.ok(read(other, 90));
  db.exec("UPDATE auth_users SET password_hash='changed'");
  assert.equal(read(other, 90), null);
});

test("session cookie parsing ignores malformed values", () => {
  assert.deepEqual(parseCookies("bad=%; a=one; encoded=hello%20world"), {
    a: "one",
    encoded: "hello world",
  });
});
