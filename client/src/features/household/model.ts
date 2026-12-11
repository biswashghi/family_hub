import { addDaysISO, formatShortDate, type Item, type Note } from "../../api";
import type { Entry } from "../../types";

export const tabs = {
  all: "Overview",
  tasks: "Tasks",
  notes: "Notes",
  items: "Items",
  history: "History",
} as const;
export type Tab = keyof typeof tabs;
export type HomeEntry = Extract<Entry, { kind: "task" | "item" | "note" }>;

export function homeTab(hash: string): Tab {
  if (hash === "#notes") return "notes";
  return (
    (Object.keys(tabs) as Tab[]).find((tab) => hash === "#home/" + tab) ?? "all"
  );
}
export function isHistory(e: HomeEntry) {
  if (e.kind === "note") return !!e.item.is_archived;
  if (e.kind === "task") return e.item.status === "done";
  return e.item.status !== "active";
}
export function itemDate(item: Item) {
  return [item.replace_by_date, item.restock_by_date]
    .filter((date): date is string => !!date)
    .sort()[0];
}
export function dueText(date: string, today: string) {
  if (date === today) return "Today";
  if (date === addDaysISO(today, 1)) return "Tomorrow";
  return (
    (date < today ? "Overdue · " : "") +
    formatShortDate(date) +
    (date.slice(0, 4) === today.slice(0, 4) ? "" : ", " + date.slice(0, 4))
  );
}
export const noteTypes = {
  quick_note: "Quick note",
  checklist: "Checklist",
  reference: "Reference",
  idea: "Idea",
};
export function checklist(note: Note) {
  return note.body
    .split("\n")
    .map((line, index) => {
      const marker = line.match(/^\s*(?:[-*]\s+)?\[([ xX])\]\s*/);
      return {
        index,
        done: marker?.[1].toLowerCase() === "x",
        label: line.slice(marker?.[0].length ?? 0).trim(),
      };
    })
    .filter((row) => row.label);
}
export function toggleLine(note: Note, index: number) {
  const lines = note.body.split("\n");
  const row = checklist(note).find((row) => row.index === index);
  if (row) lines[index] = (row.done ? "[ ] " : "[x] ") + row.label;
  return lines.join("\n");
}
