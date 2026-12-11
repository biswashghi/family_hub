import { useRef, useState, useEffect } from "react";
import { Check, Users, UserPlus, X, Pencil } from "lucide-react";
import { api } from "../api";
import type { Controller } from "../features/app/useAppController";
import {
  defaultRole,
  type Person,
  type Assignment,
} from "../features/app/family";
import type { ModalState } from "../types";

function Avatar({ person }: { person: Person }) {
  const letters = person.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={"avatar hue" + (person.id.charCodeAt(0) % 5)}
    >
      {letters}
    </span>
  );
}

export function FamilyDialog({
  c,
  adding,
  onClose,
}: {
  c: Controller;
  adding: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, edit] = useState<Person | null | undefined>(
    adding ? null : undefined,
  );
  const [error, setError] = useState("");
  const [saving, save] = useState(false);
  const people = c.data!.people;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    dialog.current?.querySelector("input")?.focus();
  }, [editing]);
  const demo = c.session?.demo;
  async function write(values: object, person?: Person) {
    if (saving || demo) return;
    save(true);
    setError("");
    try {
      await api(person ? "/api/people/" + person.id : "/api/people", {
        method: person ? "PATCH" : "POST",
        body: JSON.stringify(values),
      });
      if (person?.id === c.selected?.id && "archived" in values)
        c.setFilter("");
      await c.refreshFamily();
      if (adding) onClose();
      else edit(undefined);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save this person.",
      );
    } finally {
      save(false);
    }
  }
  return (
    <>
      <dialog
        ref={dialog}
        aria-labelledby="familyTitle"
        onCancel={(e) => {
          e.preventDefault();
          if (!saving) onClose();
        }}
      >
        <div className="dialogBody">
          <div className="heading">
            <h2 id="familyTitle">
              <Users />
              {editing === undefined
                ? "Family"
                : editing
                  ? "Edit person"
                  : "Add person"}
            </h2>
            <button
              className="icon"
              aria-label="Close family"
              disabled={saving}
              onClick={() => onClose()}
            >
              <X />
            </button>
          </div>
          {editing === undefined ? (
            <>
              <p>
                Choose a person to see their records across Family Hub. Everyone
                with the household login can see all records.
              </p>
              {people.map((p) => (
                <div className="personRow" key={p.id}>
                  <button
                    className="choice"
                    disabled={!!p.archived || saving}
                    onClick={() => {
                      c.setFilter(p.id);
                      onClose();
                    }}
                  >
                    <Avatar person={p} />
                    <span>
                      {p.name}
                      <small>
                        {[p.relationship, p.archived ? "Archived" : ""]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </span>
                  </button>
                  {!demo && (
                    <button
                      className="icon"
                      aria-label={"Edit " + p.name}
                      onClick={() => edit(p)}
                    >
                      <Pencil />
                    </button>
                  )}
                </div>
              ))}
              {!demo && (
                <button className="primary" onClick={() => edit(null)}>
                  <UserPlus />
                  Add person
                </button>
              )}
            </>
          ) : (
            <form
              className="personForm"
              onSubmit={(e) => {
                e.preventDefault();
                void write(
                  Object.fromEntries(new FormData(e.currentTarget)),
                  editing ?? undefined,
                );
              }}
            >
              <label>
                Name
                <input
                  name="name"
                  maxLength={80}
                  defaultValue={editing?.name}
                  required
                  placeholder="Name or nickname"
                />
              </label>
              <label>
                Relationship (optional)
                <input
                  list="relations"
                  name="relationship"
                  maxLength={60}
                  defaultValue={editing?.relationship}
                  placeholder="Choose or type your own"
                />
              </label>
              <datalist id="relations">
                {[
                  "Parent",
                  "Partner",
                  "Adult child",
                  "Child",
                  "Grandparent",
                  "Sibling",
                  "Relative",
                  "Friend",
                  "Caregiver",
                ].map((label) => (
                  <option key={label}>{label}</option>
                ))}
              </datalist>
              <small>
                Profiles organize shared records. They don’t create accounts or
                restrict access.
              </small>
              <div className="heading">
                <button
                  className="secondary"
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    if (adding) onClose();
                    else edit(undefined);
                    setError("");
                  }}
                >
                  Cancel
                </button>
                <button className="primary" disabled={saving}>
                  {editing ? "Save changes" : "Add person"}
                </button>
              </div>
              {editing && (
                <button
                  type="button"
                  className="link"
                  disabled={saving}
                  onClick={() => {
                    if (
                      editing.archived ||
                      confirm(
                        "Archive " +
                          editing.name +
                          "? Existing assignments stay linked. You can restore this person later.",
                      )
                    )
                      void write({ archived: !editing.archived }, editing);
                  }}
                >
                  {editing.archived ? "Restore person" : "Archive person"}
                </button>
              )}
            </form>
          )}
          {error && (
            <p className="formError" role="alert">
              {error}
            </p>
          )}
        </div>
      </dialog>
    </>
  );
}

export function PeopleFields({
  c,
  modal,
}: {
  c: Controller;
  modal: ModalState;
}) {
  const { kind } = modal;
  const role = defaultRole(kind);
  const original = modal.item ? c.data!.assignments(kind, modal.item.id) : [];
  const [links, setLinks] = useState<Assignment[]>(() => {
    if (modal.mode === "edit") return original;
    if (kind === "task" && modal.fromNote) {
      const people = c
        .data!.assignments("note", modal.fromNote.id)
        .filter((l) =>
          c.data!.people.some((p) => p.id === l.person_id && !p.archived),
        );
      if (people.length)
        return people.map(({ person_id }) => ({ person_id, role: "assignee" }));
    }
    return c.selected ? [{ role, person_id: c.selected.id }] : [];
  });
  const eligible = (r: Assignment["role"]) =>
    c.data!.people.filter(
      (p) =>
        !p.archived ||
        original.some((l) => l.person_id === p.id && l.role === r),
    );
  if (!c.data!.people.length)
    return (
      <small className="fullField">
        Add people from your profile menu to link family members.
      </small>
    );
  return (
    <section className="fullField assignment">
      <input type="hidden" name="people" value={JSON.stringify(links)} />
      {kind === "bill" && (
        <label>
          Who pays?
          <select
            name="payer"
            value={links.find((l) => l.role === "payer")?.person_id ?? ""}
            onChange={(e) => {
              const others = links.filter((l) => l.role !== "payer");
              if (e.target.value)
                others.push({ role: "payer", person_id: e.target.value });
              setLinks(others);
            }}
          >
            <option value="">No named payer</option>
            {eligible("payer").map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.archived ? " (archived)" : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      <span>
        {role === "assignee"
          ? "Assigned to"
          : kind === "bill"
            ? "Who is this bill for?"
            : "Related people"}
      </span>
      <div>
        {eligible(role).map((p) => {
          const selected = links.some(
            (l) => l.person_id === p.id && l.role === role,
          );
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={selected}
              title={p.relationship}
              onClick={() =>
                setLinks(
                  selected
                    ? links.filter(
                        (l) => l.role !== role || l.person_id !== p.id,
                      )
                    : [...links, { role, person_id: p.id }],
                )
              }
            >
              <Avatar person={p} />
              {p.name}
              {p.archived ? " (archived)" : ""}
              {selected && <Check />}
            </button>
          );
        })}
      </div>
      <small>
        {role === "assignee"
          ? "Leave empty for an unassigned record."
          : "Leave empty for the whole household."}
      </small>
    </section>
  );
}
