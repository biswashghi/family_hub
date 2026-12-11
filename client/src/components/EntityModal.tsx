import { submitEntityForm } from "../features/entities/submitEntityForm";
import {
  StatementField,
  FinanceFields,
} from "../features/entities/FinanceFields";
import { PeopleFields } from "./Family";
import type { Controller } from "../features/app/useAppController";
import { useState, useEffect, useRef, type FormEvent } from "react";
import { EntityFields } from "../features/entities/EntityFields";
import type { ModalState } from "../types";

export function EntityModal({
  c,
  modal,
}: {
  c: Controller;
  modal: ModalState;
}) {
  const { busy, failure: error } = c;
  const demo = !!c.session?.demo;
  const today = (modal.mode === "create" && modal.date) || c.data!.agenda.today;
  const onClose = () => c.open(null);
  const [file, setFile] = useState<File | undefined>(
    modal.mode === "create" ? modal.file : undefined,
  );
  const finance = modal.kind === "document" || modal.kind === "bill";
  const uploading = modal.kind === "document" && modal.mode === "create";
  const payment =
    modal.mode === "edit" && modal.kind === "bill" && modal.payment
      ? modal
      : null;
  const title = payment
    ? "Record payment"
    : modal.mode === "create" && modal.fromNote
      ? "Create task from note"
      : uploading
        ? "Upload document"
        : (modal.mode === "create" ? "Add " : demo ? "View " : "Edit ") +
          modal.kind;
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    if (!uploading && window.innerWidth > 740)
      dialog.querySelector<HTMLElement>("input:enabled:not([hidden])")?.focus();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    if (error)
      dialogRef.current
        ?.querySelector(".formError")
        ?.scrollIntoView({ block: "center" });
  }, [error]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (demo) return;
    const form = new FormData(event.currentTarget);
    if (payment) {
      void c.update(
        payment,
        {
          status: "paid",
          statement_amount: form.get("statement_amount"),
        },
        "Bill marked paid",
      );
      return;
    }
    if (file) form.set("file", file);
    const message =
      modal.mode === "edit"
        ? "Changes saved"
        : uploading
          ? "Document uploaded"
          : modal.kind === "bill"
            ? "Bill added"
            : modal.kind === "task"
              ? "Task added"
              : modal.kind === "note"
                ? "Note saved"
                : "Item added";
    void c.mutate(modal.kind, () => submitEntityForm(modal, form), message);
  }

  return (
    <dialog
      ref={dialogRef}
      className={"entityModal" + (finance ? " financeModal" : "")}
      aria-labelledby="entity-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="modalHeader">
        <h2 id="entity-modal-title">{title}</h2>
        <button
          className="iconAction"
          type="button"
          onClick={onClose}
          aria-label="Close"
        >
          ×
        </button>
      </div>
      {modal.mode === "create" && modal.fromNote && (
        <p>
          The original note will stay in Household. Changes to this task won’t
          change the note.
        </p>
      )}
      <form className="entityForm" onSubmit={submit}>
        <fieldset disabled={busy || (demo && modal.mode === "edit")}>
          {payment ? (
            <StatementField bill={payment.item} paying />
          ) : finance ? (
            <FinanceFields c={c} file={file} setFile={setFile} modal={modal} />
          ) : (
            <>
              <EntityFields modal={modal} today={today} />
              <PeopleFields modal={modal} c={c} />
            </>
          )}
        </fieldset>
        {error && (
          <p className="formError" role="alert">
            {error}
          </p>
        )}
        {demo && (
          <p>
            {finance && modal.mode === "create"
              ? "Preview only. Files stay on this device and changes won’t be saved."
              : modal.mode === "create"
                ? "Preview only. Changes won’t be saved."
                : "Read-only demo"}
          </p>
        )}
        <div className="modalActions">
          <button
            className="actionButton quiet"
            type="button"
            onClick={onClose}
          >
            {demo ? "Close" : "Cancel"}
          </button>
          {!demo && (
            <button
              className="actionButton primary"
              type="submit"
              disabled={demo || busy || (uploading && !file)}
            >
              {busy
                ? file
                  ? "Uploading…"
                  : "Saving…"
                : modal.mode === "create"
                  ? uploading
                    ? "Upload document"
                    : "Add " + modal.kind
                  : payment
                    ? "Mark paid"
                    : "Save changes"}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
