import { DownloadLink } from "../../components/RecordActions";
import { useState } from "react";
import { FileText } from "lucide-react";
import {
  formatMoney,
  formatShortDate,
  type Bill,
  type DocumentRecord,
} from "../../api";
import { FilePicker, fileTitle, fileSize } from "../../components/FilePicker";
import { PeopleFields } from "../../components/Family";
import type { Controller } from "../app/useAppController";
import type { ModalState } from "../../types";

type Props = {
  c: Controller;
  modal: ModalState;
  file?: File;
  setFile: (file?: File) => void;
};
function DownloadFile({ doc, demo }: { doc: DocumentRecord; demo: boolean }) {
  return (
    <div className="fileInfo fullField">
      <FileText />
      <span>
        <strong>{doc.file_name}</strong>
        <small>
          {[
            fileSize(doc.size_bytes),
            doc.created_at && formatShortDate(doc.created_at.slice(0, 10)),
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </span>
      {!demo && <DownloadLink doc={doc} compact />}
    </div>
  );
}

export function FinanceFields(props: Props) {
  const { c, modal, file } = props;
  const [title, setTitle] = useState(
    modal.item && "title" in modal.item ? modal.item.title : fileTitle(file),
  );
  function pick(next?: File) {
    if (!title || title === fileTitle(file)) setTitle(fileTitle(next));
    props.setFile(next);
  }
  const demo = !!c.session?.demo;
  if (modal.kind === "document") {
    const doc = modal.item;
    return (
      <>
        {doc ? (
          <DownloadFile doc={doc} demo={demo} />
        ) : (
          <FilePicker file={file} onPick={pick} disabled={c.busy} />
        )}
        {(file || doc) && (
          <>
            <label className="fullField">
              Document name
              <input
                name="title"
                placeholder="e.g. School registration"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </label>
            <label>
              Type
              <input
                list="docOptions"
                name="doc_type"
                defaultValue={doc?.type || "Document"}
                required
              />
            </label>
            <datalist id="docOptions">
              {[
                "Document",
                "Statement",
                "Receipt",
                "Insurance",
                "ID",
                "Medical",
                "School",
                "Warranty",
                "Tax",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </datalist>
            <label>
              Expires on (optional)
              <input
                type="date"
                name="expiry_date"
                defaultValue={doc?.expiry_date || ""}
              />
            </label>
            <label className="fullField">
              Linked bill
              <select name="bill_id" defaultValue={doc?.bill_id || ""}>
                <option value="">No linked bill</option>
                {c.data!.entries.map(
                  (e) =>
                    e.kind === "bill" && (
                      <option key={e.item.id} value={e.item.id}>
                        {e.item.title} · {formatShortDate(e.item.due_date)}
                      </option>
                    ),
                )}
              </select>
            </label>
            <label className="checkField fullField">
              <input
                type="checkbox"
                name="is_pinned"
                defaultChecked={doc?.is_pinned}
              />
              Pin to top
            </label>
            <PeopleFields c={c} modal={modal} />
            <details className="fullField">
              <summary>Category, tags and notes</summary>
              <div>
                <label>
                  Category
                  <input name="category" defaultValue={doc?.category || ""} />
                </label>
                <label>
                  Tags
                  <input
                    name="tags"
                    defaultValue={doc?.tags || ""}
                    placeholder="School, travel"
                  />
                </label>
                <label className="fullField">
                  Notes
                  <textarea
                    rows={3}
                    name="notes"
                    defaultValue={doc?.notes || ""}
                  />
                </label>
              </div>
            </details>
          </>
        )}
      </>
    );
  }
  if (modal.kind !== "bill") return null;
  const bill = modal.item;
  return (
    <>
      <label className="fullField">
        Bill name
        <input
          name="title"
          placeholder="e.g. Home internet"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
      </label>
      <Schedule bill={bill} today={c.data!.agenda.today} />
      <div className="fullField billFlags">
        <label className="checkField">
          <input
            type="checkbox"
            name="autopay_enabled"
            defaultChecked={bill?.autopay_enabled}
          />
          Autopay
        </label>
        <label className="checkField">
          <input
            type="checkbox"
            name="is_subscription"
            defaultChecked={bill?.is_subscription}
          />
          Subscription
        </label>
      </div>
      {bill &&
        c.data!.entries.map(
          (e) =>
            e.kind === "document" &&
            e.item.bill_id === bill.id && (
              <DownloadFile key={e.item.id} doc={e.item} demo={demo} />
            ),
        )}
      {(!demo || !bill) && (
        <FilePicker file={file} onPick={pick} disabled={c.busy} compact />
      )}
      <PeopleFields c={c} modal={modal} />
      <details className="fullField">
        <summary>Payment details and notes</summary>
        <div>
          <label>
            Category
            <input
              name="category"
              required
              defaultValue={bill?.category || "other"}
            />
          </label>
          <label>
            Payment source
            <input
              name="source"
              placeholder="e.g. Checking"
              defaultValue={bill?.source || ""}
            />
          </label>
          {bill?.responsibility_label && (
            <label>
              Previous responsibility label
              <input
                name="responsibility_label"
                defaultValue={bill.responsibility_label}
              />
            </label>
          )}
          <label>
            Status
            <select name="status" defaultValue={bill?.status || "open"}>
              <option value="open">Open</option>
              <option value="paid">Paid</option>
              <option value="skipped">Skipped</option>
            </select>
          </label>
          <label className="fullField">
            Notes
            <textarea rows={3} name="notes" defaultValue={bill?.notes || ""} />
          </label>
        </div>
      </details>
    </>
  );
}

export function StatementField({
  bill,
  paying = false,
}: {
  bill?: Bill;
  paying?: boolean;
}) {
  const last = bill?.last_paid_amount;
  return (
    <label className="fullField statementField">
      {paying && bill && (
        <strong>
          {bill.title} · Due {formatShortDate(bill.due_date)}
        </strong>
      )}
      {paying ? "Amount paid (" + bill?.currency + ")" : "This statement"}
      <input
        name="statement_amount"
        type="number"
        step="0.01"
        min="0"
        inputMode="decimal"
        required={paying}
        defaultValue={bill?.statement_amount ?? ""}
        placeholder={paying ? "0.00" : "Enter when the bill arrives"}
      />
      <small>
        {last != null &&
          "Last paid " + formatMoney(last, bill?.currency) + ". "}
        {!paying &&
          "Until then, we use your budget or last payment as the estimate."}
      </small>
    </label>
  );
}

function Schedule({ bill, today }: { bill?: Bill; today: string }) {
  const [amountType, type] = useState(
    bill?.amount_type && bill.amount_type !== "fixed" ? "variable" : "fixed",
  );
  const [unit, repeat] = useState<string>(bill?.recurrence_unit || "month");
  const [date, setDate] = useState(bill?.due_date || today);
  const [interval, setIntervalValue] = useState(
    String(bill?.recurrence_interval || 1),
  );
  return (
    <>
      <div className="amountGroup">
        <label htmlFor="billAmount">
          {amountType === "fixed" ? "Amount" : "Budget"}
        </label>
        <div className="amountInput">
          <input
            type="number"
            id="billAmount"
            aria-label={amountType === "fixed" ? "Amount" : "Budget"}
            name="amount"
            inputMode="decimal"
            min="0"
            step="0.01"
            required={amountType === "fixed"}
            defaultValue={
              bill?.amount_type === "unknown" ? "" : (bill?.amount ?? "")
            }
            placeholder={amountType === "fixed" ? "0.00" : "Optional"}
          />
          <input
            name="currency"
            aria-label="Currency"
            pattern="[a-zA-Z]{3}"
            required
            maxLength={3}
            defaultValue={bill?.currency || "USD"}
          />
        </div>
      </div>
      <label>
        Billing
        <select
          name="amount_type"
          value={amountType}
          onChange={(e) => type(e.target.value)}
        >
          <option value="fixed">Fixed</option>
          <option value="variable">By statement</option>
        </select>
      </label>
      {amountType === "variable" && <StatementField bill={bill} />}
      <label>
        Due date
        <input
          type="date"
          name="due_date"
          value={date}
          required
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <label>
        Repeat
        <select
          name="recurrence_unit"
          value={unit}
          onChange={(e) => repeat(e.target.value)}
        >
          <option value="one_time">Once</option>
          <option value="day">Daily</option>
          <option value="week">Weekly</option>
          <option value="month">Monthly</option>
          <option value="year">Yearly</option>
        </select>
      </label>
      {unit !== "one_time" ? (
        <details className="fullField scheduleOptions">
          <summary>
            Every {interval === "1" ? unit : interval + " " + unit + "s"} from{" "}
            {date ? formatShortDate(date) : "due date"}
          </summary>
          <div>
            <label>
              Interval ({unit}s)
              <input
                type="number"
                min="1"
                required
                name="recurrence_interval"
                value={interval}
                onChange={(e) => setIntervalValue(e.target.value)}
              />
            </label>
            <label>
              End date (optional)
              <input
                type="date"
                name="recurrence_end_date"
                min={date}
                defaultValue={bill?.recurrence_end_date || ""}
              />
            </label>
          </div>
        </details>
      ) : (
        <input type="hidden" name="recurrence_end_date" value="" />
      )}
      <input
        type="hidden"
        name="recurrence_day_of_month"
        value={
          bill?.due_date === date ? bill.recurrence_day_of_month || "" : ""
        }
      />
    </>
  );
}
