import { useState } from "react";
import { ListChecks, NotebookPen, Package, Plus, Search } from "lucide-react";
import type { Controller } from "../features/app/useAppController";
import {
  homeTab,
  tabs,
  type Tab,
  isHistory,
  type HomeEntry,
  itemDate,
  noteTypes,
} from "../features/household/model";
import { TaskRow, ItemRow } from "../features/household/WorkRows";
import { NoteCard } from "../features/household/NoteCard";

export function HouseholdView({ c }: { c: Controller }) {
  const [query, search] = useState("");
  const [type, setType] = useState("");
  const tab = homeTab(c.hash);
  const history = tab === "history";
  const results = c
    .searchEntries(query, "home")
    .filter(
      (e): e is HomeEntry =>
        e.kind === "task" || e.kind === "item" || e.kind === "note",
    );
  const visible = results.filter((e) => isHistory(e) === history);
  const tasks = visible
    .flatMap((e) => (e.kind === "task" ? [e.item] : []))
    .sort((a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999"));
  const items = visible
    .flatMap((e) => (e.kind === "item" ? [e.item] : []))
    .sort((a, b) =>
      (itemDate(a) || "9999").localeCompare(itemDate(b) || "9999"),
    );
  const notes = visible
    .flatMap((e) => (e.kind === "note" ? [e.item] : []))
    .filter(
      (n) =>
        tab !== "notes" ||
        !type ||
        (type === "pinned" ? n.is_pinned : n.note_type === type),
    )
    .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned));
  const overview = tab === "all";
  const show = (kind: Tab, length: number) =>
    tab === kind ||
    ((overview || history) &&
      (length > 0 || (!history && !query && !c.selected)));
  const matching = !!query || !!c.selected;
  const found = visible.some(
    (e) => overview || history || e.kind + "s" === tab,
  );
  const empty = (label: string) => (
    <p>{matching ? "No matching " + label + "." : "No " + label + " yet."}</p>
  );
  const historyCount = results.filter(isHistory).length;
  const preview = overview && !matching;
  function more(tab: Tab, count: number, limit: number) {
    if (!preview || count <= limit) return null;
    return (
      <a className="link boardMore" href={"#home/" + tab}>
        View all {count} {tab}
      </a>
    );
  }
  return (
    <>
      <div className="boardTools">
        <div className="boardTabs" role="group" aria-label="Household views">
          {(Object.keys(tabs) as Tab[]).map((key) => (
            <a
              key={key}
              aria-current={tab === key ? "page" : undefined}
              href={key === "all" ? "#home" : "#home/" + key}
            >
              {tabs[key]}
              {key === "history" &&
                query &&
                historyCount > 0 &&
                " (" + historyCount + ")"}
            </a>
          ))}
        </div>
        <label className="search">
          <Search />
          <input
            type="search"
            placeholder="Search household"
            value={query}
            aria-label="Search household records"
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      {!found && (history || matching) ? (
        <section className="card boardEmpty">
          <h2>{matching ? "No matching records" : "Nothing in history yet"}</h2>
          <p>
            {matching
              ? "Try a different search or view."
              : "Completed tasks, finished items and archived notes will appear here."}
          </p>
          {query && (
            <button className="link" onClick={() => search("")}>
              Clear search
            </button>
          )}
          {tab !== "all" && (
            <a className="link" href="#home">
              Overview
            </a>
          )}
        </section>
      ) : (
        <div
          className={
            "houseBoard " + (overview || history ? "combined" : "single")
          }
        >
          {(show("tasks", tasks.length) || show("items", items.length)) && (
            <div className="workStack">
              {show("tasks", tasks.length) && (
                <section className="card workPanel">
                  <div className="heading">
                    <h2>
                      <ListChecks />
                      {history ? "Completed tasks" : "Tasks"}{" "}
                      <small>{tasks.length}</small>
                    </h2>
                    {!history && (
                      <button
                        className="link"
                        onClick={() => c.open({ kind: "task", mode: "create" })}
                      >
                        <Plus />
                        Add task
                      </button>
                    )}
                  </div>
                  {tasks.slice(0, preview ? 5 : undefined).map((task) => (
                    <TaskRow key={task.id} c={c} task={task} />
                  ))}
                  {more("tasks", tasks.length, 5)}
                  {!tasks.length && empty("tasks")}
                </section>
              )}
              {show("items", items.length) && (
                <section className="card workPanel inventory">
                  <div className="heading">
                    <h2>
                      <Package />
                      {history ? "Past items" : "Items"}{" "}
                      <small>{items.length}</small>
                    </h2>
                    {!history && (
                      <button
                        className="link"
                        onClick={() => c.open({ kind: "item", mode: "create" })}
                      >
                        <Plus />
                        Add item
                      </button>
                    )}
                  </div>
                  {items.slice(0, preview ? 3 : undefined).map((item) => (
                    <ItemRow key={item.id} c={c} item={item} />
                  ))}
                  {more("items", items.length, 3)}
                  {!items.length && (
                    <p>Track what needs replacing or restocking.</p>
                  )}
                </section>
              )}
            </div>
          )}
          {show("notes", notes.length) && (
            <section className="noteBoard">
              <div className="heading">
                <h2>
                  <NotebookPen />
                  {history ? "Archived notes" : "Notes"}{" "}
                  <small>{notes.length}</small>
                </h2>
                {!history && (
                  <button
                    className="link"
                    onClick={() => c.open({ kind: "note", mode: "create" })}
                  >
                    <Plus />
                    Add note
                  </button>
                )}
              </div>
              {tab === "notes" && (
                <div className="typeOptions">
                  {Object.entries({
                    "": "All",
                    pinned: "Pinned",
                    ...noteTypes,
                  }).map(([key, label]) => (
                    <button
                      key={key}
                      aria-pressed={key === type}
                      onClick={() => setType(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              <div className="memoGrid">
                {notes.slice(0, preview ? 3 : undefined).map((note) => (
                  <NoteCard key={note.id} c={c} note={note} />
                ))}
              </div>
              {more("notes", notes.length, 3)}
              {!notes.length && (
                <p>
                  {type && tab === "notes"
                    ? "No notes of this type."
                    : "Save a checklist, idea or reference for the family."}
                </p>
              )}
            </section>
          )}
        </div>
      )}
    </>
  );
}
