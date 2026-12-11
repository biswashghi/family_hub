import type { Kind } from "../../types";

export type Person = {
  id: string;
  name: string;
  relationship: string;
  archived: 0 | 1;
};
export type Assignment = {
  person_id: string;
  role: "assignee" | "payer" | "for";
};
export type Family = {
  people: Person[];
  links: (Assignment & { kind: Kind; record_id: string })[];
};

export function defaultRole(kind: Kind) {
  return kind === "task" || kind === "item" ? "assignee" : "for";
}
export function familyIndex(family: Family) {
  const people = new Map(family.people.map((person) => [person.id, person]));
  const byRecord = new Map<string, Assignment[]>();
  for (const { kind, record_id, person_id, role } of family.links) {
    const key = kind + ":" + record_id;
    if (!byRecord.has(key)) byRecord.set(key, []);
    byRecord.get(key)!.push({ person_id, role });
  }
  function assignments(kind: Kind, id: string) {
    return byRecord.get(kind + ":" + id) ?? [];
  }
  function description(kind: Kind, id: string) {
    const links = assignments(kind, id);
    return (["payer", "assignee", "for"] as const)
      .map((role) => {
        const names = links
          .filter((l) => l.role === role)
          .map((l) => people.get(l.person_id)?.name);
        if (!names.length) return "";
        return (
          (role === "payer"
            ? "Payer: "
            : role === "assignee"
              ? "Assigned to "
              : "For ") + names.join(", ")
        );
      })
      .filter(Boolean)
      .join(" · ");
  }
  return { people: family.people, assignments, description };
}
