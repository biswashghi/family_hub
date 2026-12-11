import { rmSync } from "node:fs";

// A statement is a normal document. Keep it when the associated bill is deleted.
export function registerBillFileRoutes(app, { db, upload, bills, documents }) {
  const save = db.transaction((billId, payload, file) => {
    const result = billId
      ? bills.update(billId, payload)
      : bills.create(payload);
    if (result.error) return result;
    const { bill } = result;
    const doc = documents.create(file, {
      title: bill.title + " — " + payload.due_date,
      doc_type: "Statement",
      category: "Bills",
      bill_id: bill.id,
    });
    if (doc.error) throw new Error(doc.error);
    db.prepare(
      `INSERT INTO document_people(record_id,person_id,role)
      SELECT DISTINCT ?,person_id,'for' FROM bill_people WHERE record_id=?`,
    ).run(doc.document.id, bill.id);
    return { ...result, ...doc };
  });
  function write(req, res, next) {
    if (!req.file)
      return res.status(400).json({ error: "Choose a statement to attach." });
    let saved = false;
    try {
      let data;
      try {
        data = JSON.parse(req.body.bill);
      } catch {
        data = null;
      }
      if (!data || typeof data !== "object" || !data.due_date)
        return res
          .status(400)
          .json({ error: "Enter bill details and a due date." });
      const result = save(req.params.id, data, req.file);
      if (result.error)
        return res.status(result.status || 400).json({ error: result.error });
      saved = true;
      return res.status(req.params.id ? 200 : 201).json(result);
    } catch (error) {
      next(error);
    } finally {
      if (!saved) rmSync(req.file.path, { force: true });
    }
  }
  app.post("/api/bills/with-file", upload.single("file"), write);
  app.patch("/api/bills/:id/with-file", upload.single("file"), write);
}
