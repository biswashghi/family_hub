import {
  CalendarDays,
  Folder,
  ListChecks,
  NotebookPen,
  WalletCards,
  Package,
  FileText,
  CircleCheck,
  ReceiptText,
} from "lucide-react";
import type { Bill, DocumentRecord, Item, Note, Task } from "./api";

export const NAV = [
  { view: "today", label: "Today", icon: CalendarDays },
  { view: "home", label: "Household", icon: ListChecks },
  { view: "money", label: "Bills", icon: WalletCards },
  { view: "docs", label: "Documents", icon: Folder },
] as const;
export type ViewName = (typeof NAV)[number]["view"];
export const kinds = {
  task: { label: "Task", icon: CircleCheck, view: "home" },
  bill: { label: "Bill", icon: ReceiptText, view: "money" },
  item: { label: "Item", icon: Package, view: "home" },
  document: { label: "Document", icon: FileText, view: "docs" },
  note: { label: "Note", icon: NotebookPen, view: "home" },
} as const;
export type Kind = keyof typeof kinds;
type Entities = {
  bill: Bill;
  task: Task;
  item: Item;
  document: DocumentRecord;
  note: Note;
};
export type Entry = { [K in Kind]: { kind: K; item: Entities[K] } }[Kind];
export type ModalState =
  | (Entry & { mode: "edit"; payment?: boolean })
  | {
      kind: Kind;
      mode: "create";
      date?: string;
      file?: File;
      fromNote?: Note;
      item?: undefined;
    };
export function titleOf(entry: Entry) {
  return entry.kind === "item" ? entry.item.name : entry.item.title;
}
export function matches(entry: Entry, query: string) {
  return Object.values(entry.item).some(
    (value) =>
      typeof value === "string" &&
      value.toLowerCase().includes(query.trim().toLowerCase()),
  );
}
