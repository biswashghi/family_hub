import { api } from "../../api";
import type { ModalState } from "../../types";
export async function submitEntityForm(modal: ModalState, form: FormData) {
  form.delete("payer");
  if (modal.kind === "document") {
    if (modal.mode === "create")
      return api("/api/documents", { method: "POST", body: form });
    return api(`/api/documents/${modal.item?.id}`, {
      method: "PATCH",
      body: JSON.stringify(formObject(form, ["is_pinned"])),
    });
  }

  const body = formObject(form, [
    "autopay_enabled",
    "is_subscription",
    "is_pinned",
    "is_archived",
  ]);
  if (modal.kind === "bill") {
    if (modal.item) {
      body.expected_due_date = modal.item.due_date;
      body.expected_status = modal.item.status;
    }
    body.amount = body.amount === "" ? null : Number(body.amount);
    body.recurrence_interval = Number(body.recurrence_interval || 1);
  }
  if (modal.kind === "task")
    body.repeat_interval = Number(body.repeat_interval || 1);

  const resource = modal.kind + "s";
  const path =
    modal.mode === "create"
      ? `/api/${resource}`
      : `/api/${resource}/${modal.item?.id}`;
  const file = form.get("file");
  if (modal.kind === "bill" && file instanceof File) {
    const upload = new FormData();
    upload.set("bill", JSON.stringify(body));
    upload.set("file", file);
    return api(path + "/with-file", {
      method: modal.mode === "create" ? "POST" : "PATCH",
      body: upload,
    });
  }
  return api(path, {
    method: modal.mode === "create" ? "POST" : "PATCH",
    body: JSON.stringify(body),
  });
}

function formObject(form: FormData, booleans: string[] = []) {
  const result: Record<string, string | boolean | number | null> = {};
  for (const [key, value] of form.entries())
    if (!(value instanceof File)) result[key] = value;
  for (const booleanKey of booleans)
    result[booleanKey] = form.get(booleanKey) === "on";
  return result;
}
