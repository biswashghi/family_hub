import { FinanceIntro, FinanceList } from "./FinanceList";
import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { addDaysISO } from "../api";
import type { Entry } from "../types";
import type { Controller } from "../features/app/useAppController";

const sections = {
  money: {
    title: "Bills",
    add: "bill",
    filters: ["All", "Open", "Overdue", "Autopay", "Subscriptions", "Paid"],
  },
  docs: {
    title: "Documents",
    add: "document",
    filters: ["All", "Pinned", "Linked bills", "Expiring soon", "Expired"],
  },
} as const;

function included(e: Entry, filter: string, today: string, through: string) {
  switch (e.kind) {
    case "bill":
      return (
        filter === "All" ||
        (filter === "Open" && e.item.status === "open") ||
        (filter === "Paid" && e.item.status === "paid") ||
        (filter === "Autopay" && e.item.autopay_enabled) ||
        (filter === "Subscriptions" && e.item.is_subscription) ||
        (filter === "Overdue" &&
          e.item.status === "open" &&
          e.item.due_date < today)
      );
    case "document":
      return (
        filter === "All" ||
        (filter === "Pinned" && e.item.is_pinned) ||
        (filter === "Linked bills" && e.item.bill_id) ||
        (filter === "Expired" &&
          e.item.expiry_date &&
          e.item.expiry_date < today) ||
        (filter === "Expiring soon" &&
          e.item.expiry_date &&
          e.item.expiry_date >= today &&
          e.item.expiry_date <= through)
      );
  }
}

export function Collection({ c }: { c: Controller }) {
  const [query, search] = useState("");
  const [index, setIndex] = useState(0);
  if (c.view === "today" || c.view === "home") return null;
  const { title, add, filters } = sections[c.view];

  const scope = c.searchEntries("", c.view);
  const entries = query ? c.searchEntries(query, c.view) : scope;
  const today = c.data!.agenda.today;
  const through = addDaysISO(today, 30);
  const groups = filters.map((filter) =>
    entries.filter((e) => included(e, filter, today, through)),
  );
  return (
    <>
      <div className="collectionHead">
        <h1>{title}</h1>
        <button
          className="primary"
          onClick={() => c.open({ kind: add, mode: "create" })}
        >
          <Plus />
          {add === "document" ? "Upload" : "Add bill"}
        </button>
      </div>
      <FinanceIntro c={c} entries={scope} />
      <section className={"card library " + c.view}>
        <div className="filters">
          <label className="search">
            <Search />
            <input
              type="search"
              value={query}
              placeholder={"Search " + title.toLowerCase()}
              aria-label={"Search " + title}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div>
            {filters.map((filter, i) => (
              <button
                key={filter}
                aria-pressed={i === index}
                onClick={() => setIndex(i)}
              >
                {filter} <span>{groups[i].length}</span>
              </button>
            ))}
          </div>
        </div>
        <FinanceList entries={groups[index]} c={c} />
        {!groups[index].length && (
          <p className="empty">
            {query || index || c.selected
              ? "No matching records."
              : "Nothing here yet. Add your first " + add + " to get started."}
          </p>
        )}
      </section>
    </>
  );
}
