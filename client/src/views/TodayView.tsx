import { NoteCard } from "../features/household/NoteCard";
import { defaultRole } from "../features/app/family";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  NotebookPen,
  Zap,
} from "lucide-react";
import { api } from "../api";
import type { Controller } from "../features/app/useAppController";
import { DeadlineCalendar } from "../components/DeadlineCalendar";

export function TodayView({ c }: { c: Controller }) {
  const [kind, setKind] = useState<"task" | "note">("task");
  const [draft, setDraft] = useState({ task: "", note: "" });
  const notes = c
    .data!.entries.flatMap((e) =>
      e.kind === "note" && !e.item.is_archived && c.includes(e.kind, e.item.id)
        ? [e.item]
        : [],
    )
    .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned))
    .slice(0, 3);
  const task = kind === "task";
  const title = draft[kind].trim();
  return (
    <div className="dashboard">
      <DeadlineCalendar c={c} />
      <aside>
        <section className="card capture">
          <h2>
            <Zap />
            Quick add
          </h2>
          <div className="switch">
            <button aria-pressed={task} onClick={() => setKind("task")}>
              <CheckCircle2 />
              Task
            </button>
            <button aria-pressed={!task} onClick={() => setKind("note")}>
              <NotebookPen />
              Note
            </button>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!title || c.locked) return;
              const body = task
                ? {
                    title,
                    due_date: c.data!.agenda.today,
                    status: "open",
                    repeat_unit: "none",
                  }
                : { title, body: title, note_type: "quick_note" };
              if (
                await c.mutate(
                  kind,
                  () =>
                    api("/api/" + kind + "s", {
                      method: "POST",
                      body: JSON.stringify({
                        ...body,
                        people: c.selected
                          ? [
                              {
                                person_id: c.selected.id,
                                role: defaultRole(kind),
                              },
                            ]
                          : [],
                      }),
                    }),
                  task ? "Task added for today" : "Note saved",
                )
              )
                setDraft((current) => ({ ...current, [kind]: "" }));
            }}
          >
            <input
              aria-label={task ? "Task for today" : "Quick note"}
              placeholder={
                task ? "Add a task for today…" : "Write a quick note…"
              }
              onFocus={(event) => {
                if (window.innerWidth <= 740)
                  event.currentTarget.scrollIntoView({ block: "center" });
              }}
              value={draft[kind]}
              disabled={c.locked}
              onChange={(e) => setDraft({ ...draft, [kind]: e.target.value })}
            />
            <button aria-label={"Add " + kind} disabled={!title || c.locked}>
              <ArrowUp />
            </button>
          </form>
          {c.selected && (
            <small>
              {task ? "Assigned to " : "Related to "}
              {c.selected.name}
            </small>
          )}
          {c.session?.demo && <small>Read-only demo</small>}
        </section>
        <section className="card notes">
          <div className="heading">
            <h2>
              <NotebookPen />
              Notes
            </h2>
            <a href="#home/notes">
              View all <ArrowRight />
            </a>
          </div>
          {notes.map((note) => (
            <NoteCard key={note.id} c={c} note={note} compact />
          ))}
          {!notes.length && (
            <button
              className="paper"
              onClick={() => c.open({ kind: "note", mode: "create" })}
            >
              Write your first household note
            </button>
          )}
        </section>
      </aside>
    </div>
  );
}
