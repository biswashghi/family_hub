import { Archive, ArchiveRestore, ListPlus, Pin } from "lucide-react";
import { PinButton } from "../../components/RecordActions";
import type { Note } from "../../api";
import type { Controller } from "../app/useAppController";
import { checklist, noteTypes, toggleLine } from "./model";

export function NoteCard({
  c,
  note,
  compact = false,
}: {
  c: Controller;
  note: Note;
  compact?: boolean;
}) {
  const entry = { kind: "note", item: note } as const;
  const archived = !!note.is_archived;
  const rows = note.note_type === "checklist" ? checklist(note) : [];
  const checked = rows.filter((row) => row.done).length;
  const people = c.data!.description("note", note.id);
  const open = () => c.open({ ...entry, mode: "edit" });
  if (compact)
    return (
      <button className="paper" onClick={open}>
        {note.is_pinned && <Pin />}
        <strong>{note.title}</strong>
        {rows.length ? (
          <span>
            {checked} of {rows.length} checked
          </span>
        ) : (
          note.body !== note.title && <span>{note.body}</span>
        )}
      </button>
    );
  return (
    <section className={"memo " + note.note_type}>
      <div className="heading">
        <small>
          {noteTypes[note.note_type as keyof typeof noteTypes] || "Note"}
          {rows.length > 0 && " · " + checked + "/" + rows.length}
        </small>
        {!archived &&
          (c.session?.demo ? (
            note.is_pinned && <Pin />
          ) : (
            <PinButton c={c} entry={entry} compact />
          ))}
      </div>
      <button className="memoBody" onClick={open}>
        <strong>{note.title}</strong>
        {!rows.length && note.title !== note.body && <span>{note.body}</span>}
      </button>
      {rows.length > 0 && (
        <div className="checks">
          {rows.map((row) => (
            <label key={row.index}>
              <input
                type="checkbox"
                checked={row.done}
                disabled={c.locked || archived}
                onChange={() =>
                  c.update(
                    entry,
                    { body: toggleLine(note, row.index) },
                    row.done ? "Unchecked" : "Checked",
                  )
                }
              />
              <span>{row.label}</span>
            </label>
          ))}
        </div>
      )}
      {note.tags && <small>{note.tags}</small>}
      {people && <small>{people}</small>}
      {!c.session?.demo && (
        <footer>
          {!archived && (
            <button
              disabled={c.busy}
              title="Copy this note into a new task"
              onClick={() =>
                c.open({ kind: "task", mode: "create", fromNote: note })
              }
            >
              <ListPlus />
              Create task
            </button>
          )}
          <button
            disabled={c.busy}
            onClick={() =>
              c.update(
                entry,
                { is_archived: !archived },
                archived ? "Note restored" : "Note archived",
              )
            }
          >
            {archived ? <ArchiveRestore /> : <Archive />}
            {archived ? "Restore" : "Archive"}
          </button>
        </footer>
      )}
    </section>
  );
}
