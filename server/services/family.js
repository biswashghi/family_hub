import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";

const tables = {
  bill: "bills",
  task: "tasks",
  item: "household_items",
  document: "documents",
  note: "notes",
};

export function createFamilySchema(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS people (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    relationship TEXT NOT NULL DEFAULT '',
    archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1))
  )`);
  for (const [kind, table] of Object.entries(tables)) {
    db.exec(`CREATE TABLE IF NOT EXISTS ${kind}_people (
      record_id TEXT NOT NULL REFERENCES ${table}(id) ON DELETE CASCADE,
      person_id TEXT NOT NULL REFERENCES people(id),
      role TEXT NOT NULL,
      PRIMARY KEY(record_id, person_id, role)
    )`);
  }
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS one_bill_payer ON bill_people(record_id) WHERE role='payer'",
  );
}

export function createFamilyService(db) {
  const find = db.prepare("SELECT * FROM people WHERE id=?");
  const readLinks = db.prepare(
    Object.keys(tables)
      .map(
        (kind) =>
          `SELECT '${kind}' AS kind, record_id, person_id, role FROM ${kind}_people`,
      )
      .join(" UNION ALL "),
  );
  function save(payload, id) {
    const old = id && find.get(id);
    if (id && !old) return { error: "Person not found.", status: 404 };
    const name = payload.name ?? old?.name;
    const relationship = payload.relationship ?? old?.relationship ?? "";
    if (typeof name !== "string" || !name.trim() || name.length > 80)
      return { error: "Enter a name up to 80 characters." };
    if (typeof relationship !== "string" || relationship.length > 60)
      return { error: "Use a relationship up to 60 characters." };
    if (payload.archived !== undefined && typeof payload.archived !== "boolean")
      return { error: "Invalid archive status." };
    const personId = id || randomUUID();
    db.prepare(
      `INSERT INTO people(id,name,relationship,archived) VALUES(?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name, relationship=excluded.relationship, archived=excluded.archived`,
    ).run(
      personId,
      name.trim(),
      relationship.trim(),
      Number(payload.archived ?? old?.archived ?? false),
    );
    return { person: find.get(personId) };
  }

  // Save links and their record together. PATCH requests without people keep existing links.
  function withPeople(kind, service) {
    const table = kind + "_people";
    const existing = db.prepare(
      `SELECT 1 FROM ${table} WHERE record_id=? AND person_id=? AND role=?`,
    );
    const clear = db.prepare(`DELETE FROM ${table} WHERE record_id=?`);
    const insert = db.prepare(
      `INSERT INTO ${table}(record_id,person_id,role) VALUES(?,?,?)`,
    );
    const role = kind === "task" || kind === "item" ? "assignee" : "for";
    const write = db.transaction((method, args) => {
      const payload = args.at(-1);
      if (payload.people === undefined) return service[method](...args);
      const creating = method === "create";
      function invalid() {
        if (kind === "document" && creating && args[0]?.path)
          rmSync(args[0].path, { force: true });
        return {
          error: "Check the selected family members and try again.",
          status: 400,
        };
      }
      let links = payload.people;
      if (typeof links === "string") {
        try {
          links = JSON.parse(links);
        } catch {
          return invalid();
        }
      }
      if (!Array.isArray(links)) return invalid();
      const seen = new Set();
      let payer = false;
      for (const link of links) {
        if (typeof link?.person_id !== "string") return invalid();
        if (kind === "bill" && link.role === "payer" && !payer) payer = true;
        else if (link.role !== role) return invalid();
        const key = link.role + ":" + link.person_id;
        const person = find.get(link.person_id);
        if (
          seen.has(key) ||
          !person ||
          (person.archived &&
            (creating || !existing.get(args[0], link.person_id, link.role)))
        )
          return invalid();
        seen.add(key);
      }
      const result = service[method](...args);
      if (result.error) return result;
      const id = result[kind].id;
      clear.run(id);
      for (const link of links) insert.run(id, link.person_id, link.role);
      return result;
    });
    return {
      ...service,
      create: (...args) => write("create", args),
      update: (...args) => write("update", args),
    };
  }
  return {
    save,
    withPeople,
    list: () => ({
      people: db
        .prepare("SELECT * FROM people ORDER BY archived,name COLLATE NOCASE")
        .all(),
      links: readLinks.all(),
    }),
  };
}
