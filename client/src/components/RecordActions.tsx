import { Download, Pin, PinOff, Trash2 } from "lucide-react";
import { api, type DocumentRecord } from "../api";
import type { Controller } from "../features/app/useAppController";
import { titleOf, type Entry } from "../types";

export function DeleteButton({
  c,
  entry,
}: {
  c: Controller;
  entry: Extract<Entry, { kind: "task" | "document" | "bill" }>;
}) {
  const title = titleOf(entry);
  function remove() {
    const warning =
      entry.kind === "bill" ? " Attached files will stay in Documents." : "";
    if (confirm("Delete “" + title + "” permanently?" + warning))
      void c.mutate(
        entry.kind,
        () => api(`/api/${entry.kind}s/${entry.item.id}`, { method: "DELETE" }),
        "Deleted",
      );
  }
  return (
    <button
      className="icon"
      title="Delete"
      aria-label={"Delete " + title}
      disabled={c.busy}
      onClick={remove}
    >
      <Trash2 />
    </button>
  );
}

export function PinButton({
  c,
  entry,
  compact = false,
}: {
  c: Controller;
  entry: Extract<Entry, { kind: "document" | "note" }>;
  compact?: boolean;
}) {
  const pinned = entry.item.is_pinned;
  const label = pinned ? "Unpin" : "Pin";
  return (
    <button
      className={compact ? "icon" : undefined}
      title={label}
      aria-label={label + " " + titleOf(entry)}
      disabled={c.busy}
      onClick={() =>
        c.update(entry, { is_pinned: !pinned }, pinned ? "Unpinned" : "Pinned")
      }
    >
      {pinned ? <PinOff /> : <Pin />}
      {!compact && label}
    </button>
  );
}

export function DownloadLink({
  doc,
  compact = false,
}: {
  doc: DocumentRecord;
  compact?: boolean;
}) {
  return (
    <a
      className={compact ? "icon" : "link"}
      href={`/api/documents/${doc.id}/download`}
      title="Download"
      aria-label={"Download " + (doc.file_name || doc.title)}
    >
      <Download />
      {!compact && "Download"}
    </a>
  );
}
