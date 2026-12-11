import type { Bill } from "../api";

export function formatMoney(amount: number | null | undefined, currency = "USD") {
  if (amount === null || amount === undefined) return "Pending";
  if (!/^[a-z]{3}$/i.test(currency)) return amount.toFixed(2) + " " + currency;
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
}

export function billAmount(bill: Bill) {
  const fixed = !bill.amount_type || bill.amount_type === "fixed";
  const confirmed = fixed ? bill.amount : bill.statement_amount;
  const budget = bill.amount_type === "unknown" ? null : bill.amount;
  const estimate = budget ?? bill.last_paid_amount;
  if (confirmed != null) return { value: confirmed, source: "confirmed" };
  if (estimate != null && bill.status === "open")
    return { value: estimate, source: budget == null ? "last payment" : "budget" };
  return { value: null, source: "pending" };
}

export function formatBillAmount(bill: Bill) {
  const { value, source } = billAmount(bill);
  if (value === null) return bill.status === "open" ? "Awaiting bill" : "—";
  return (source === "confirmed" ? "" : "Est. ") + formatMoney(value, bill.currency);
}

export function formatShortDate(iso?: string | null) {
  if (!iso) return "No date";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

export function todayISO() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
