import { noteTypes } from "../household/model";
import { useState } from "react";
import type {
  InputHTMLAttributes,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import type { Item, Note, Task } from "../../api";
import { todayISO } from "../../api";
import type { ModalState } from "../../types";

export function EntityFields({
  modal,
  today = todayISO(),
}: {
  modal: ModalState;
  today?: string;
}) {
  if (modal.kind === "task")
    return (
      <TaskFields
        task={modal.item}
        today={today}
        fromNote={modal.mode === "create" ? modal.fromNote : undefined}
      />
    );
  if (modal.kind === "item") return <ItemFields item={modal.item} />;
  if (modal.kind !== "note") return null;
  return <NoteFields note={modal.item} />;
}

function TaskFields({
  task,
  today,
  fromNote,
}: {
  task?: Task;
  today: string;
  fromNote?: Note;
}) {
  const [repeat, setRepeat] = useState(task?.repeat_unit || "none");
  return (
    <>
      <Field
        name="title"
        label="Task name"
        defaultValue={task?.title ?? fromNote?.title}
        required
      />
      <Field name="area" label="Area" defaultValue={task?.area || ""} />
      <Field
        name="due_date"
        label="Due date"
        type="date"
        defaultValue={task ? task.due_date || "" : today}
        required={repeat !== "none"}
      />
      <SelectField
        name="status"
        label="Status"
        defaultValue={task?.status || "open"}
        options={
          repeat === "none" || task?.status === "done"
            ? ["open", "done", "snoozed"]
            : ["open", "snoozed"]
        }
      />
      <SelectField
        name="repeat_unit"
        label="Repeat"
        value={repeat}
        onChange={(e) => setRepeat(e.target.value)}
        options={["none", "day", "week", "month"]}
      />
      {repeat !== "none" && (
        <Field
          name="repeat_interval"
          min="1"
          label={"Interval (" + repeat + "s)"}
          type="number"
          defaultValue={String(task?.repeat_interval || 1)}
        />
      )}
      <TextArea
        name="notes"
        label="Notes"
        defaultValue={task?.notes ?? fromNote?.body ?? ""}
      />
    </>
  );
}

function ItemFields({ item }: { item?: Item }) {
  return (
    <>
      <Field name="name" label="Name" defaultValue={item?.name} required />
      <SelectField
        name="type"
        label="Type"
        defaultValue={item?.type || "other"}
        options={[
          "filter",
          "battery",
          "supply",
          "appliance_part",
          "pantry",
          "cleaning",
          "other",
        ]}
      />
      <SelectField
        name="status"
        label="Status"
        defaultValue={item?.status || "active"}
        options={["active", "replaced", "restocked", "archived"]}
      />
      <Field
        name="replace_by_date"
        label="Replace by"
        type="date"
        defaultValue={item?.replace_by_date || ""}
      />
      <Field
        name="restock_by_date"
        label="Restock by"
        type="date"
        defaultValue={item?.restock_by_date || ""}
      />
      <Field
        name="location"
        label="Location"
        defaultValue={item?.location || ""}
      />
      <TextArea name="notes" label="Notes" defaultValue={item?.notes || ""} />
    </>
  );
}

function NoteFields({ note }: { note?: Note }) {
  const [type, setType] = useState(note?.note_type || "quick_note");
  return (
    <>
      <label className="fullField">
        Title
        <input
          name="title"
          defaultValue={note?.title}
          placeholder="Give your note a name"
          required
        />
      </label>
      <div className="fullField typeOptions" aria-label="Note type">
        <input type="hidden" name="note_type" value={type} />
        {Object.entries(noteTypes).map(([key, name]) => (
          <button
            type="button"
            key={key}
            aria-pressed={key === type}
            onClick={() => setType(key)}
          >
            {name}
          </button>
        ))}
      </div>
      <TextArea
        name="body"
        label={type === "checklist" ? "Checklist · One item per line" : "Note"}
        rows={7}
        defaultValue={note?.body || ""}
        placeholder={
          type === "checklist" ? "Milk\nCoffee\nBread" : "Write a note…"
        }
        required
      />
      <label className="fullField">
        Tags
        <input
          name="tags"
          defaultValue={note?.tags}
          placeholder="e.g. school, supplies"
        />
      </label>
      <CheckField
        name="is_pinned"
        label="Pin to top"
        defaultChecked={!!note?.is_pinned}
      />
      {note && (
        <CheckField
          name="is_archived"
          label="Archived"
          defaultChecked={!!note.is_archived}
        />
      )}
    </>
  );
}

function Field({
  label,
  ...props
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label>
      <span>{label}</span>
      <input {...props} />
    </label>
  );
}

function TextArea({
  label,
  ...props
}: { label: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className="fullField">
      <span>{label}</span>
      <textarea rows={3} {...props} />
    </label>
  );
}

function SelectField({
  label,
  options,
  ...props
}: {
  label: string;
  options: string[];
} & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label>
      <span>{label}</span>
      <select {...props}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option[0].toUpperCase() + option.slice(1).replaceAll("_", " ")}
          </option>
        ))}
      </select>
    </label>
  );
}

function CheckField({
  label,
  ...props
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="checkField">
      <input type="checkbox" {...props} />
      <span>{label}</span>
    </label>
  );
}
