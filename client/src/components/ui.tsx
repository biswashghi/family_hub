import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  CalendarDays,
  ChevronDown,
  Heart,
  House,
  Plus,
  Search,
  X,
} from "lucide-react";
import { ProfileMenu } from "./ProfileMenu";
import { NAV, kinds, titleOf, type Kind } from "../types";
import type { Controller } from "../features/app/useAppController";

export function Brand() {
  return (
    <span className="brand">
      <span>
        <House />
        <Heart />
      </span>
      Family Hub
    </span>
  );
}

export function Shell({ c, children }: { c: Controller; children: ReactNode }) {
  const [panel, show] = useState<"search" | "add" | null>(null);
  const [query, search] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const demo = c.session?.demo;

  useEffect(() => {
    if (panel) {
      dialog.current?.showModal();
      dialog.current?.querySelector("input")?.focus();
    } else dialog.current?.close();
  }, [panel]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key === "k" &&
        !c.modal &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        search("");
        show("search");
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [c.modal]);
  const results = panel === "search" ? c.searchEntries(query) : [];
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: c.environment?.timeZone,
    }).format(new Date()),
  );
  const date = new Date(c.data!.agenda.today + "T12:00:00Z").toLocaleDateString(
    "en-US",
    {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    },
  );
  return (
    <>
      <header>
        <div className="wrap top">
          <a href="#today">
            <Brand />
          </a>
          <nav aria-label="Main">
            {NAV.map(({ view, label, icon: Icon }) => (
              <a
                key={view}
                href={"#" + view}
                aria-current={view === c.view ? "page" : undefined}
              >
                <Icon />
                <span>{label}</span>
              </a>
            ))}
          </nav>
          <div className="tools">
            <button
              className="icon"
              aria-label="Search household"
              title="Search (⌘/Ctrl K)"
              onClick={() => {
                search("");
                show("search");
              }}
            >
              <Search />
            </button>
            <ProfileMenu c={c} />
          </div>
        </div>
      </header>
      <main className="wrap">
        {c.view === "today" && (
          <section className="hero">
            <div className="date">
              <CalendarDays />
              {date}
            </div>
            <h1>
              Good {hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}
              !
            </h1>
            <button className="primary" onClick={() => show("add")}>
              <Plus />
              Add new
              <ChevronDown />
            </button>
          </section>
        )}
        {c.selected && (
          <button
            className="activePerson"
            onClick={() => c.setFilter("")}
            title="Show everyone"
          >
            Showing records for {c.selected.name}
            <X />
          </button>
        )}
        {c.view === "home" && (
          <div className="collectionHead">
            <h1>Household</h1>
            <button className="primary" onClick={() => show("add")}>
              <Plus />
              Add new
              <ChevronDown />
            </button>
          </div>
        )}
        {children}
      </main>
      <dialog
        ref={dialog}
        aria-labelledby="dialogTitle"
        onCancel={() => show(null)}
        onClick={(e) => {
          if (e.target === dialog.current) show(null);
        }}
      >
        {panel && (
          <div className="dialogBody">
            <div className="heading">
              <h2 id="dialogTitle">
                {panel === "search"
                  ? c.selected
                    ? "Search records for " + c.selected.name
                    : "Search household"
                  : "Add new"}
              </h2>
              <button
                className="icon"
                aria-label="Close"
                onClick={() => show(null)}
              >
                <X />
              </button>
            </div>
            {panel === "add" &&
              (Object.keys(kinds) as Kind[])
                .filter(
                  (kind) => c.view !== "home" || kinds[kind].view === "home",
                )
                .map((kind) => {
                  const { icon: Icon, label } = kinds[kind];
                  return (
                    <button
                      className="choice"
                      key={kind}
                      onClick={() => {
                        show(null);
                        c.open({ kind, mode: "create" });
                      }}
                    >
                      <span className={"glyph " + kind}>
                        <Icon />
                      </span>
                      {label}
                    </button>
                  );
                })}
            {panel === "search" && (
              <>
                <input
                  autoFocus
                  type="search"
                  placeholder="Search bills, tasks, files, notes…"
                  aria-label="Search"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <div className="results">
                  {results.map((entry) => {
                    const { icon: Icon, label } = kinds[entry.kind];
                    return (
                      <button
                        key={entry.kind + entry.item.id}
                        className="choice"
                        onClick={() => {
                          show(null);
                          c.open({ ...entry, mode: "edit" });
                        }}
                      >
                        <Icon />
                        {titleOf(entry)}
                        <small>{label}</small>
                      </button>
                    );
                  })}
                  {!results.length && <p>No matching records.</p>}
                </div>
              </>
            )}
            {demo && panel === "add" && (
              <small>Read-only demo · Preview forms without saving.</small>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
