import {
  PinButton,
  DeleteButton,
  DownloadLink,
} from "../components/RecordActions";
import { Check, FileText, Paperclip, Pin, WalletCards } from "lucide-react";
import {
  formatBillAmount,
  formatMoney,
  addDaysISO,
  formatShortDate,
  type Bill,
} from "../api";
import type { Controller } from "../features/app/useAppController";
import { FilePicker, fileSize } from "../components/FilePicker";
import type { Entry } from "../types";

export function FinanceIntro({
  c,
  entries,
}: {
  c: Controller;
  entries: Entry[];
}) {
  const today = c.data!.agenda.today;
  const open = entries.flatMap((e) =>
    e.kind === "bill" && e.item.status === "open" ? [e.item] : [],
  );
  const totals = new Map<string, number>();
  const due = open.filter(
    (b) => b.due_date >= today && b.due_date <= addDaysISO(today, 29),
  );
  const overdue = open.filter((b) => b.due_date < today).length;
  let unknown = 0,
    estimates = false;
  for (const b of due) {
    if (b.amount === null || b.amount_type === "unknown") {
      unknown++;
      continue;
    }
    if (b.amount_type === "variable" || b.amount_type === "estimated")
      estimates = true;
    totals.set(b.currency, (totals.get(b.currency) ?? 0) + b.amount);
  }
  return (
    <div className={"financeIntro " + c.view}>
      {c.view === "money" && (
        <div className="billTotal">
          <WalletCards />
          <div>
            <span>Bills due in the next 30 days</span>
            <strong>
              {[...totals]
                .map(([currency, amount]) => formatMoney(amount, currency))
                .join(" + ") || (unknown ? "Amount pending" : "None due")}
            </strong>
            <small>
              {[
                due.length +
                  " " +
                  (due.length === 1 ? "bill" : "bills") +
                  " · Next payment only",
                estimates && "Includes estimates",
                unknown > 0 && unknown + " without amounts",
                overdue > 0 && overdue + " overdue excluded",
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </div>
        </div>
      )}
      <FilePicker
        onPick={(file) => {
          if (file)
            c.open({
              kind: c.view === "money" ? "bill" : "document",
              mode: "create",
              file,
            });
        }}
        disabled={c.busy}
        compact={false}
        purpose={
          c.view === "money" ? "Start with a statement" : "Upload a document"
        }
      />
    </div>
  );
}

export function FinanceList({
  c,
  entries,
}: {
  c: Controller;
  entries: Entry[];
}) {
  const today = c.data!.agenda.today;
  if (c.view === "docs") {
    const bills = new Map(
      c.data!.entries.flatMap((e) =>
        e.kind === "bill" ? [[e.item.id, e.item.title] as const] : [],
      ),
    );
    return (
      <div className="documentsGrid">
        {entries.map((e) => {
          if (e.kind !== "document") return null;
          const doc = e.item;
          const linked = doc.bill_id && bills.get(doc.bill_id);
          const expiry = doc.expiry_date;
          const ext = doc.file_name?.includes(".")
            ? doc.file_name.split(".").pop()?.slice(0, 7).toUpperCase()
            : "FILE";
          return (
            <section key={doc.id} className="fileCard">
              <button
                className="fileOpen"
                onClick={() => c.open({ ...e, mode: "edit" })}
              >
                <span className="fileHead">
                  <span className="fileMark" data-ext={ext}>
                    <FileText />
                    {ext}
                  </span>
                  {doc.is_pinned && <Pin />}
                </span>
                <strong>{doc.title}</strong>
                <small>
                  {[doc.type, fileSize(doc.size_bytes)]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
                <small>{doc.file_name}</small>
                {linked && (
                  <small className="related">
                    <Paperclip />
                    {linked}
                  </small>
                )}
                <small className="related">
                  {c.data!.description("document", doc.id)}
                </small>
                {expiry && (
                  <small
                    className={expiry <= addDaysISO(today, 30) ? "danger" : ""}
                  >
                    {expiry < today ? "Expired " : "Expires "}
                    {formatShortDate(expiry)}, {expiry.slice(0, 4)}
                  </small>
                )}
              </button>
              {!c.session?.demo && (
                <div className="fileTools">
                  <DownloadLink doc={doc} />
                  <PinButton c={c} entry={e} compact />
                  <DeleteButton c={c} entry={e} />
                </div>
              )}
            </section>
          );
        })}
      </div>
    );
  }
  const buckets = [
    "Overdue",
    "Due today",
    "Next 7 days",
    "Later",
    "Paid or skipped",
  ];
  const groups = buckets.map(() => [] as Bill[]);
  for (const e of entries) {
    if (e.kind !== "bill") continue;
    const b = e.item;
    groups[
      b.status !== "open"
        ? 4
        : b.due_date < today
          ? 0
          : b.due_date === today
            ? 1
            : b.due_date <= addDaysISO(today, 7)
              ? 2
              : 3
    ].push(b);
  }
  const files = new Set(
    c.data!.entries.flatMap((e) =>
      e.kind === "document" ? [e.item.bill_id] : [],
    ),
  );
  return (
    <div className="billLedger">
      {groups.map(
        (list, i) =>
          list.length > 0 && (
            <section key={i}>
              <h3 className={i === 0 ? "danger" : ""}>
                {buckets[i]} <span>{list.length}</span>
              </h3>
              {list.map((b) => (
                <article key={b.id}>
                  <button
                    className="summary"
                    onClick={() =>
                      c.open({ kind: "bill", item: b, mode: "edit" })
                    }
                  >
                    <span className="dueStamp">
                      {formatShortDate(b.due_date).split(" ")[0]}
                      <b>{Number(b.due_date.slice(-2))}</b>
                    </span>
                    <span>
                      <strong>
                        {b.title} {files.has(b.id) && <Paperclip />}
                      </strong>
                      <small>
                        {[
                          b.source || b.category,
                          b.autopay_enabled && "Autopay",
                          b.is_subscription && "Subscription",
                          b.status !== "open" && b.status,
                          b.last_paid_due_date &&
                            "Paid for " + formatShortDate(b.last_paid_due_date),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                      <small className="related">
                        {c.data!.description("bill", b.id) ||
                          b.responsibility_label}
                      </small>
                    </span>
                    <b>{formatBillAmount(b)}</b>
                  </button>
                  {!c.session?.demo && (
                    <fieldset disabled={c.busy} className="actions">
                      {b.status === "open" && (
                        <button
                          onClick={() => c.complete({ kind: "bill", item: b })}
                        >
                          <Check />
                          Mark paid
                        </button>
                      )}
                      <DeleteButton c={c} entry={{ kind: "bill", item: b }} />
                    </fieldset>
                  )}
                </article>
              ))}
            </section>
          ),
      )}
    </div>
  );
}
