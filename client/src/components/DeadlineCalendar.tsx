import { useState, useEffect } from "react";
import {
  CalendarDays,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Repeat2,
} from "lucide-react";
import {
  api,
  addDaysISO,
  formatBillAmount,
  formatShortDate,
  type Agenda,
  type CalendarEvent,
  type Bill,
  type Task,
  type Item,
} from "../api";
import { kinds, type Entry } from "../types";
import type { Controller } from "../features/app/useAppController";

function weekday(date: string, width: "long" | "short") {
  return new Date(date + "T12:00Z").toLocaleDateString("en-US", {
    weekday: width,
    timeZone: "UTC",
  });
}

export function DeadlineCalendar({ c }: { c: Controller }) {
  const agenda = c.data!.agenda;
  const today = agenda.today;
  const [start, setStart] = useState(today);
  const [selected, select] = useState("");
  const [moving, setMoving] = useState<CalendarEvent>();
  const [dragging, drag] = useState(false);
  const [target, highlight] = useState("");
  function cancelMove() {
    setMoving(undefined);
    drag(false);
    highlight("");
  }
  async function reschedule(date: string) {
    if (!moving || moving.kind !== "task" || date < today) return;
    cancelMove();
    if (date === moving.scheduled_date) return;
    if (
      await c.update(
        { kind: "task", item: moving.source as Task },
        { due_date: date },
        "Task moved to " + formatShortDate(date),
      )
    )
      select("");
  }
  const [remote, setRemote] = useState<Agenda>();
  const [error, setError] = useState("");
  const dates = Array.from({ length: 7 }, (_, i) => addDaysISO(start, i));
  const end = dates[6];
  const local = start >= agenda.from && end <= agenda.through;
  useEffect(() => {
    setError("");
    setRemote(undefined);
    if (local) return;
    const abort = new AbortController();
    api<Agenda>(`/api/agenda?from=${start}&through=${end}`, {
      signal: abort.signal,
    })
      .then(setRemote)
      .catch((err) => {
        if (!abort.signal.aborted) setError(err.message);
      });
    return () => abort.abort();
  }, [start, end, agenda, local]);
  function move(date: string) {
    setStart(date);
    select("");
  }
  const active = local ? agenda : remote?.from === start ? remote : undefined;
  const events = (date: string) =>
    active?.events.filter(
      (e) => e.display_date === date && c.includes(e.kind, e.source_id),
    ) ?? [];
  const visible = selected
    ? [selected]
    : dates.filter((date) => events(date).length || date === today);
  return (
    <section
      className="card schedule"
      onKeyDown={(e) => {
        if (e.key === "Escape") cancelMove();
      }}
    >
      <div className="heading">
        <h2>
          <CalendarDays />
          Agenda
        </h2>
        <div className="weeks">
          <button
            aria-label="Previous week"
            onClick={() => move(addDaysISO(start, -7))}
          >
            <ChevronLeft />
          </button>
          <button title="Return to today" onClick={() => move(today)}>
            {start === today
              ? formatShortDate(start) + " – " + formatShortDate(end)
              : "Today"}
          </button>
          <button
            aria-label="Next week"
            onClick={() => move(addDaysISO(start, 7))}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      {start !== today && (
        <p>
          {formatShortDate(start)} – {formatShortDate(end)}, {end.slice(0, 4)}
        </p>
      )}
      {moving && !dragging && (
        <div role="status" className="moving">
          <span>
            Choose a new day for <strong>{moving.title}</strong>
          </span>
          <button className="link" onClick={cancelMove}>
            Cancel
          </button>
        </div>
      )}
      <div className={"strip" + (moving ? " choosing" : "")}>
        {dates.map((date) => (
          <button
            key={date}
            aria-label={
              weekday(date, "long") +
              " " +
              formatShortDate(date) +
              ", " +
              events(date).length +
              " scheduled"
            }
            className={target === date ? "target" : ""}
            disabled={!!moving && date < today}
            onDragOver={(e) => {
              if (moving && date >= today) {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                highlight(date);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              void reschedule(date);
            }}
            aria-current={date === today ? "date" : undefined}
            aria-pressed={selected === date}
            onClick={() =>
              moving
                ? void reschedule(date)
                : select(selected === date ? "" : date)
            }
          >
            {weekday(date, "short")}
            <b>{Number(date.slice(-2))}</b>
            <span>
              {[...new Set(events(date).map((e) => e.kind))].map((kind) => (
                <i key={kind} className={kind} />
              ))}
            </span>
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {selected && !moving && (
          <div className="heading">
            <button className="link" onClick={() => select("")}>
              Show full week
            </button>
            {selected >= today && (
              <button
                className="link"
                onClick={() =>
                  c.open({ kind: "task", mode: "create", date: selected })
                }
              >
                Add task for {formatShortDate(selected)}
              </button>
            )}
          </div>
        )}
        {error ? (
          <p role="alert">{error}</p>
        ) : !active ? (
          <p>Loading agenda…</p>
        ) : !visible.length ? (
          <p>Nothing scheduled this week.</p>
        ) : (
          visible.map((date) => (
            <div key={date} className="group">
              <h3>
                {date === today
                  ? "Today"
                  : date === addDaysISO(today, 1)
                    ? "Tomorrow"
                    : weekday(date, "long")}{" "}
                <span>{formatShortDate(date)}</span>
              </h3>
              {events(date).map((event) => (
                <EventRow
                  key={event.id}
                  event={event}
                  c={c}
                  cancelMove={cancelMove}
                  beginMove={(isDrag) => {
                    setMoving(event);
                    drag(isDrag);
                    if (!isDrag)
                      document
                        .querySelector(".strip")
                        ?.scrollIntoView({ block: "center" });
                  }}
                />
              ))}
              {!events(date).length && (
                <p>
                  Nothing scheduled for{" "}
                  {date === today ? "today" : formatShortDate(date)}.
                </p>
              )}
            </div>
          ))
        )}
      </div>
      <button className="link next" onClick={() => move(addDaysISO(start, 7))}>
        Next week <ChevronRight />
      </button>
    </section>
  );
}

function EventRow({
  event: e,
  c,
  beginMove,
  cancelMove,
}: {
  event: CalendarEvent;
  c: Controller;
  beginMove: (dragging: boolean) => void;
  cancelMove: () => void;
}) {
  const { icon: Icon, label } = kinds[e.kind];
  const entry = { kind: e.kind, item: e.source } as Entry;
  const extra =
    e.kind === "task"
      ? (e.source as Task).area
      : e.kind === "bill"
        ? (e.source as Bill).autopay_enabled
          ? "Autopay"
          : (e.source as Bill).source
        : e.kind === "item"
          ? (e.source as Item).location
          : "Expires";
  const movable = e.kind === "task" && e.is_actionable && !c.locked;
  return (
    <div className="event">
      <button
        className="summary"
        draggable={movable}
        title={movable ? "Drag to a day or open task" : undefined}
        onDragStart={(event) => {
          event.dataTransfer.setData("text/plain", e.title);
          event.dataTransfer.effectAllowed = "move";
          beginMove(true);
        }}
        onDragEnd={cancelMove}
        disabled={!e.is_actionable}
        onClick={() => c.open({ ...entry, mode: "edit" })}
      >
        <span className={"glyph " + e.kind}>
          <Icon />
        </span>
        <span>
          <strong>{e.title}</strong>
          <small className={e.is_overdue ? "danger" : ""}>
            {e.is_overdue
              ? "Overdue · " + formatShortDate(e.original_due_date)
              : [label, extra].filter(Boolean).join(" · ")}
          </small>
          <small className="related">
            {c.data!.description(e.kind, e.source_id) ||
              (e.kind === "bill"
                ? (e.source as Bill).responsibility_label
                : "")}
          </small>
        </span>
        {e.kind === "bill" && <b>{formatBillAmount(e.source as Bill)}</b>}
        {e.is_forecast && (
          <small>
            <Repeat2 />
            Forecast
          </small>
        )}
        {e.kind === "item" && (
          <small>{e.action === "replace" ? "Replace" : "Restock"}</small>
        )}
        {e.is_actionable && <ChevronRight />}
      </button>
      {movable && (
        <button
          className="icon move"
          title="Move to another day"
          aria-label={"Move " + e.title}
          onClick={() => beginMove(false)}
        >
          <CalendarClock />
        </button>
      )}
      {e.is_actionable &&
        !c.session?.demo &&
        (e.kind === "task" || e.kind === "bill") && (
          <button
            className="done"
            title={e.kind === "task" ? "Complete task" : "Mark paid"}
            aria-label={
              (e.kind === "task" ? "Complete " : "Mark paid ") + e.title
            }
            disabled={c.busy}
            onClick={() => c.complete(entry)}
          >
            <Check />
          </button>
        )}
    </div>
  );
}
