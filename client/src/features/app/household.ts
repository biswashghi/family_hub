import {
  api,
  type Agenda,
  type BillsResponse,
  type TasksResponse,
  type ItemsResponse,
  type DocumentsResponse,
  type NotesResponse,
} from "../../api";
import { kinds, type Kind, type Entry } from "../../types";
import { familyIndex, type Family } from "./family";

const loaders: Record<Kind, () => Promise<Entry[]>> = {
  task: async () =>
    (await api<TasksResponse>("/api/tasks")).tasks.map((item) => ({
      kind: "task",
      item,
    })),
  item: async () =>
    (await api<ItemsResponse>("/api/items")).items.map((item) => ({
      kind: "item",
      item,
    })),
  bill: async () =>
    (await api<BillsResponse>("/api/bills")).bills.map((item) => ({
      kind: "bill",
      item,
    })),
  document: async () =>
    (await api<DocumentsResponse>("/api/documents")).documents.map((item) => ({
      kind: "document",
      item,
    })),
  note: async () =>
    (await api<NotesResponse>("/api/notes?include_archived=1")).notes.map(
      (item) => ({ kind: "note", item }),
    ),
};

export type Household = ReturnType<typeof familyIndex> & {
  agenda: Agenda;
  entries: Entry[];
};
export async function loadHousehold(
  current?: Household,
  changed?: Kind | "person",
): Promise<Household> {
  // Saving a bill can create a statement. Deleting one also unlinks its documents.
  const affected = (kind: Kind) =>
    !current ||
    !changed ||
    kind === changed ||
    (changed === "bill" && kind === "document");
  const [family, agenda, ...groups] = await Promise.all([
    api<Family>("/api/people"),
    current && (changed === "note" || changed === "person")
      ? current.agenda
      : api<Agenda>("/api/agenda"),
    ...(Object.keys(kinds) as Kind[]).map((kind) =>
      affected(kind)
        ? loaders[kind]()
        : current!.entries.filter((e) => e.kind === kind),
    ),
  ]);
  return { ...familyIndex(family), agenda, entries: groups.flat() };
}
