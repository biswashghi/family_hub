import {
  Archive,
  Check,
  ChevronRight,
  Package,
  Repeat2,
  Undo2,
} from "lucide-react";
import type { Controller } from "../app/useAppController";
import { DeleteButton } from "../../components/RecordActions";
import { formatShortDate, type Item, type Task } from "../../api";
import { dueText } from "./model";

export function TaskRow({ c, task }: { c: Controller; task: Task }) {
  const entry = { kind: "task", item: task } as const;
  const done = task.status === "done";
  const today = c.data!.agenda.today;
  const repeat = task.repeat_unit && task.repeat_unit !== "none";
  const info = [
    task.area,
    c.data!.description("task", task.id),
    task.status === "snoozed" && "Snoozed",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="workRow">
      <button
        className={"tick" + (done ? " checked" : "")}
        aria-label={(done ? "Reopen " : "Complete ") + task.title}
        disabled={c.locked}
        onClick={() =>
          done
            ? c.update(entry, { status: "open" }, "Task reopened")
            : c.complete(entry)
        }
      >
        {done && <Check />}
      </button>
      <button
        className="workDetail"
        onClick={() => c.open({ ...entry, mode: "edit" })}
      >
        <span>
          <strong>{task.title}</strong>
          {info && <small>{info}</small>}
        </span>
        <small
          className={
            task.due_date && task.due_date < today && !done ? "danger" : ""
          }
        >
          {repeat && <Repeat2 />}
          {done
            ? "Done"
            : task.due_date
              ? dueText(task.due_date, today)
              : "No date"}
        </small>
      </button>
      {!c.session?.demo && <DeleteButton entry={entry} c={c} />}
    </div>
  );
}

export function ItemRow({ c, item }: { c: Controller; item: Item }) {
  const entry = { kind: "item", item } as const;
  const today = c.data!.agenda.today;
  const active = item.status === "active";
  const both = item.restock_by_date && item.replace_by_date;
  const details = [
    item.location || item.type.replaceAll("_", " "),
    c.data!.description("item", item.id),
    !active && item.status,
  ]
    .filter(Boolean)
    .join(" · ");
  function finish(action: "restocked" | "replaced") {
    // Completing one reminder must leave the other on the agenda.
    const field =
      action === "restocked" ? "restock_by_date" : "replace_by_date";
    return c.update(
      entry,
      both ? { [field]: null } : { status: action },
      action === "restocked" ? "Item restocked" : "Item replaced",
    );
  }
  return (
    <div className="supply">
      <button
        className="workDetail"
        onClick={() => c.open({ ...entry, mode: "edit" })}
      >
        <span className="glyph item">
          <Package />
        </span>
        <span>
          <strong>{item.name}</strong>
          <small>{details}</small>
          {active && item.replace_by_date && (
            <small className={item.replace_by_date < today ? "danger" : ""}>
              Replace by {formatShortDate(item.replace_by_date)}
            </small>
          )}
          {active && item.restock_by_date && (
            <small className={item.restock_by_date < today ? "danger" : ""}>
              Restock by {formatShortDate(item.restock_by_date)}
            </small>
          )}
        </span>
        <ChevronRight />
      </button>
      {!c.session?.demo && (
        <fieldset disabled={c.busy}>
          {active ? (
            <>
              {item.replace_by_date && (
                <button onClick={() => finish("replaced")}>Replaced</button>
              )}
              {(item.restock_by_date || !item.replace_by_date) && (
                <button onClick={() => finish("restocked")}>Restocked</button>
              )}
              <button
                className="icon"
                title="Archive item"
                aria-label={"Archive " + item.name}
                onClick={() =>
                  c.update(entry, { status: "archived" }, "Item archived")
                }
              >
                <Archive />
              </button>
            </>
          ) : (
            <button
              onClick={() =>
                c.update(entry, { status: "active" }, "Item restored")
              }
            >
              <Undo2 />
              Restore
            </button>
          )}
        </fieldset>
      )}
    </div>
  );
}
