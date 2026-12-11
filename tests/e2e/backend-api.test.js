import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig } from "../../src/config.js";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withEnv(patch, fn) {
  const previous = {};
  for (const key of Object.keys(patch)) {
    previous[key] = process.env[key];
    if (patch[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = patch[key];
    }
  }
  try {
    return fn();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

async function waitFor(fn, timeoutMs = 10000, label = "condition") {
  const start = Date.now();
  let lastError = null;
  while (Date.now() - start < timeoutMs) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${label}${lastError ? `: ${String(lastError.message || lastError)}` : ""}`);
}

function addDaysISO(iso, days) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

async function startServer(tempRoot = mkdtempSync(path.join(os.tmpdir(), "family-hub-api-"))) {
  const port = 10300 + Math.floor(Math.random() * 400);
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = spawn("node", ["server.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: String(port),
      DATA_DIR: tempRoot,
      DB_PATH: path.join(tempRoot, "family_hub_test.sqlite"),
      FAMILY_HUB_TIME_ZONE: "America/Detroit",
    },
    stdio: "pipe",
  });

  let logs = "";
  server.stdout.on("data", (chunk) => {
    logs += chunk.toString();
  });
  server.stderr.on("data", (chunk) => {
    logs += chunk.toString();
  });

  await waitFor(async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    return response.ok;
  }, 15000, "api health");

  return { baseUrl, tempRoot, server, getLogs: () => logs };
}

async function stopServer(context) {
  if (!context.server.killed) {
    context.server.kill("SIGTERM");
    await sleep(300);
    if (!context.server.killed) context.server.kill("SIGKILL");
  }
  rmSync(context.tempRoot, { recursive: true, force: true });
}

async function login(baseUrl) {
  const setupStatus = await fetch(`${baseUrl}/auth/status`);
  assert.equal(setupStatus.status, 200);
  const status = await setupStatus.json();
  if (status.setup_required) {
    const setupResponse = await fetch(`${baseUrl}/auth/setup`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "family_admin", password: "FamilyHub!2026" }),
    });
    assert.equal(setupResponse.status, 201);
    const setupCookie = setupResponse.headers.get("set-cookie");
    assert.ok(setupCookie);
    return setupCookie.split(";")[0];
  }

  const response = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "family_admin", password: "FamilyHub!2026" }),
  });
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie");
  assert.ok(cookie);
  return cookie.split(";")[0];
}

async function demoLogin(baseUrl) {
  const response = await fetch(`${baseUrl}/auth/demo`, { method: "POST" });
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie");
  assert.ok(cookie);
  return cookie.split(";")[0];
}

async function api(baseUrl, cookie, pathName, options = {}) {
  const response = await fetch(`${baseUrl}${pathName}`, {
    ...options,
    headers: {
      cookie,
      ...(options.body && !(options.body instanceof FormData) ? { "content-type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("application/json") ? await response.json() : null;
  return { response, body };
}

test("backend workflow actions support richer frontend use cases", async () => {
  const context = await startServer();
  try {
    const cookie = await login(context.baseUrl);
    const dueDate = "2026-07-14";

    const createdBill = await api(context.baseUrl, cookie, "/api/bills", {
      method: "POST",
      body: JSON.stringify({
        title: "API recurring bill",
        category: "utility",
        amount: 42,
        currency: "USD",
        due_date: dueDate,
        recurrence_unit: "week",
        recurrence_interval: 2,
      }),
    });
    assert.equal(createdBill.response.status, 201);

    const paid = await api(context.baseUrl, cookie, `/api/bills/${createdBill.body.bill.id}/mark-paid`, { method: "POST" });
    assert.equal(paid.response.status, 200);
    assert.equal(paid.body.bill.status, "open");
    assert.equal(paid.body.bill.last_paid_due_date, dueDate);
    assert.equal(paid.body.bill.due_date, addDaysISO(dueDate, 14));

    const skipped = await api(context.baseUrl, cookie, `/api/bills/${createdBill.body.bill.id}/skip`, { method: "POST" });
    assert.equal(skipped.response.status, 200);
    assert.equal(skipped.body.bill.status, "open");
    assert.equal(skipped.body.bill.due_date, addDaysISO(dueDate, 28));

    const unknownAmountBill = await api(context.baseUrl, cookie, "/api/bills", {
      method: "POST",
      body: JSON.stringify({
        title: "Variable utility bill",
        category: "utility",
        amount: null,
        amount_type: "unknown",
        currency: "USD",
        due_date: dueDate,
      }),
    });
    assert.equal(unknownAmountBill.response.status, 201);
    assert.equal(unknownAmountBill.body.bill.amount, null);
    assert.equal(unknownAmountBill.body.bill.amount_type, "unknown");
    const pathBill = `/api/bills/${unknownAmountBill.body.bill.id}`;
    const patchBill = body => api(context.baseUrl, cookie, pathBill, { method: "PATCH", body: JSON.stringify(body) });
    const budget = await patchBill({ amount_type: "variable", amount: 120 });
    assert.equal(budget.body.bill.statement_amount, null);
    assert.equal((await patchBill({ status: "paid" })).response.status, 400);
    assert.equal((await patchBill({ statement_amount: -5 })).response.status, 400);
    await patchBill({ statement_amount: 108.4 });
    const next = (await patchBill({ status: "paid" })).body.bill;
    assert.equal(next.amount, 120);
    assert.equal(next.last_paid_amount, 108.4);
    assert.equal(next.statement_amount, null);
    assert.notEqual(next.due_date, dueDate);
    const duplicate = await patchBill({ status: "paid", statement_amount: 108.4, expected_due_date: dueDate });
    assert.equal(duplicate.response.status, 409);
    const skip = (await patchBill({ statement_amount: 80, status: "skipped" })).body.bill;
    assert.equal(skip.last_paid_amount, 108.4);
    assert.equal(skip.statement_amount, null);
    const zero = (await patchBill({ statement_amount: 0, status: "paid" })).body.bill;
    assert.equal(zero.last_paid_amount, 0);

    const createdTask = await api(context.baseUrl, cookie, "/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        title: "API recurring task",
        area: "kitchen",
        due_date: dueDate,
        repeat_unit: "week",
        repeat_interval: 1,
      }),
    });
    assert.equal(createdTask.response.status, 201);

    const completedTask = await api(context.baseUrl, cookie, `/api/tasks/${createdTask.body.task.id}/complete`, { method: "POST" });
    assert.equal(completedTask.response.status, 200);
    assert.equal(completedTask.body.task.status, "open");
    assert.equal(completedTask.body.task.due_date, addDaysISO(dueDate, 7));

    const snoozedTask = await api(context.baseUrl, cookie, `/api/tasks/${createdTask.body.task.id}/snooze`, {
      method: "POST",
      body: JSON.stringify({ days: 3 }),
    });
    assert.equal(snoozedTask.response.status, 200);
    assert.equal(snoozedTask.body.task.status, "snoozed");

    const createdNote = await api(context.baseUrl, cookie, "/api/notes", {
      method: "POST",
      body: JSON.stringify({ title: "API note", body: "Archive me", note_type: "quick_note" }),
    });
    assert.equal(createdNote.response.status, 201);

    const archivedNote = await api(context.baseUrl, cookie, `/api/notes/${createdNote.body.note.id}/archive`, { method: "POST" });
    assert.equal(archivedNote.response.status, 200);
    assert.equal(archivedNote.body.note.is_archived, true);

    for (const endpoint of ["/api/agenda", "/api/money/overview", "/api/home/overview", "/api/docs/overview", "/api/notes/overview"]) {
      const overview = await api(context.baseUrl, cookie, endpoint);
      assert.equal(overview.response.status, 200, `${endpoint} should return 200`);
      assert.ok(overview.body, `${endpoint} should return a JSON body`);
    }

    const moneyOverview = await api(context.baseUrl, cookie, "/api/money/overview");
    assert.equal(typeof moneyOverview.body.summary.due_this_week, "number");

    const homeOverview = await api(context.baseUrl, cookie, "/api/home/overview");
    assert.equal(typeof homeOverview.body.metrics.openTasksCount, "number");
  } finally {
    await stopServer(context);
  }
});

test("demo login is read-only and uses sample data", async () => {
  const context = await startServer();
  try {
    const cookie = await demoLogin(context.baseUrl);

    const session = await api(context.baseUrl, cookie, "/api/session");
    assert.equal(session.response.status, 200);
    assert.equal(session.body.demo, true);

    const dashboard = await api(context.baseUrl, cookie, "/api/dashboard");
    assert.equal(dashboard.response.status, 200);
    assert.ok(dashboard.body.upcomingBills.length > 0);
    assert.ok(dashboard.body.tasksToday.length > 0);

    const createBill = await api(context.baseUrl, cookie, "/api/bills", {
      method: "POST",
      body: JSON.stringify({
        title: "Should not save",
        category: "utility",
        amount: 1,
        currency: "USD",
        due_date: "2026-07-14",
      }),
    });
    assert.equal(createBill.response.status, 403);
    assert.match(createBill.body.error, /read-only/i);

    const realCookie = await login(context.baseUrl);
    const realBills = await api(context.baseUrl, realCookie, "/api/bills");
    assert.equal(realBills.response.status, 200);
    assert.equal(realBills.body.bills.length, 0);
  } finally {
    await stopServer(context);
  }
});

test("agenda range returns every requested item and keeps overdue records on today", async () => {
  const context = await startServer();
  try {
    const cookie = await login(context.baseUrl);
    const initialAgenda = await api(context.baseUrl, cookie, "/api/agenda");
    const today = initialAgenda.body.today;

    for (let index = 1; index <= 10; index += 1) {
      const created = await api(context.baseUrl, cookie, "/api/tasks", {
        method: "POST",
        body: JSON.stringify({ title: `Calendar load ${index}`, area: "testing", due_date: today }),
      });
      assert.equal(created.response.status, 201);
    }

    const overdueDate = addDaysISO(today, -2);
    const overdueBill = await api(context.baseUrl, cookie, "/api/bills", {
      method: "POST",
      body: JSON.stringify({ title: "Overdue calendar bill", category: "utility", amount: 12, currency: "USD", due_date: overdueDate }),
    });
    assert.equal(overdueBill.response.status, 201);

    const agenda = await api(context.baseUrl, cookie, `/api/agenda?from=${today}&through=${today}`);
    assert.equal(agenda.response.status, 200);
    assert.equal(agenda.body.events.filter((event) => event.title.startsWith("Calendar load")).length, 10);
    const overdue = agenda.body.events.find((event) => event.title === "Overdue calendar bill");
    assert.equal(overdue.display_date, today);
    assert.equal(overdue.original_due_date, overdueDate);
    assert.equal(overdue.is_overdue, true);

    const invalidRange = await api(context.baseUrl, cookie, `/api/agenda?from=${today}&through=${addDaysISO(today, 85)}`);
    assert.equal(invalidRange.response.status, 400);
  } finally {
    await stopServer(context);
  }
});

test("production config no longer requires env credentials", () => {
  const config = withEnv(
    {
      NODE_ENV: "production",
    },
    () => loadConfig(process.cwd()),
  );
  assert.equal(config.nodeEnv, "production");
});

test("invalid document metadata cleans up uploaded file", async () => {
  const context = await startServer();
  try {
    const cookie = await login(context.baseUrl);
    const form = new FormData();
    form.set("title", "Bad expiry");
    form.set("doc_type", "txt");
    form.set("expiry_date", "not-a-date");
    form.set("file", new Blob(["temporary upload"], { type: "text/plain" }), "bad-expiry.txt");

    const result = await api(context.baseUrl, cookie, "/api/documents", {
      method: "POST",
      body: form,
    });

    assert.equal(result.response.status, 400);
    assert.match(result.body.error, /invalid expiry_date/);
    assert.deepEqual(readdirSync(path.join(context.tempRoot, "files")), []);
  } finally {
    await stopServer(context);
  }
});

test("family links survive recurrence and archiving and reject invalid assignments atomically", async () => {
  const context = await startServer();
  try {
    const cookie = await login(context.baseUrl);
    const request = (path, method = "GET", data) => api(context.baseUrl, cookie, "/api/" + path, {
      method, body: data instanceof FormData ? data : JSON.stringify(data),
    });
    const parent = (await request("people", "POST", { name: "Jo", relationship: "Parent" })).body.person.id;
    const kid = (await request("people", "POST", { name: "Lee", relationship: "Child" })).body.person.id;
    const links = async () => (await request("people")).body.links;
    const people = [parent, kid].map(person_id => ({ person_id, role: "assignee" }));
    const task = (await request("tasks", "POST", { title: "Garden", due_date: "2026-12-15", repeat_unit: "week", people })).body.task;
    await request("tasks/" + task.id + "/complete", "POST");
    assert.equal((await links()).length, 2);
    const rejected = await request("tasks/" + task.id, "PATCH", { title: "Unwanted", people: [{ person_id: "missing", role: "assignee" }] });
    assert.equal(rejected.response.status, 400);
    assert.equal((await request("tasks")).body.tasks[0].title, "Garden");
    const payer = { person_id: parent, role: "payer" };
    const beneficiary = { person_id: kid, role: "for" };
    const bill = { title: "Tuition", amount: 100, category: "school", due_date: "2026-12-17", responsibility_label: "Legacy" };
    assert.equal((await request("bills", "POST", { ...bill, people: [payer, { ...payer, person_id: kid }] })).response.status, 400);
    const created = (await request("bills", "POST", { ...bill, people: [payer, beneficiary] })).body.bill;
    assert.equal(created.responsibility_label, "Legacy");
    await request("bills/" + created.id + "/mark-paid", "POST");
    assert.equal((await links()).length, 4);
    const form = new FormData();
    form.set("title", "School form");
    form.set("doc_type", "school");
    form.set("file", new Blob(["sample"]), "sample.txt");
    form.set("people", JSON.stringify([beneficiary]));
    assert.equal((await request("documents", "POST", form)).response.status, 201);
    await request("people/" + kid, "PATCH", { archived: true });
    assert.equal((await links()).length, 5);
    assert.equal((await request("tasks", "POST", { title: "New", people })).response.status, 400);
    assert.equal((await request("tasks/" + task.id, "PATCH", { people })).response.status, 200);
    await request("people/" + kid, "PATCH", { name: "Lee A", archived: false });
    assert.equal((await request("notes", "POST", { title: "School", body: "Trip", people: [beneficiary] })).response.status, 201);
    await request("tasks/" + task.id, "PATCH", { people: [] });
    await request("bills/" + created.id, "DELETE");
    assert.deepEqual((await links()).map(l => l.kind).sort(), ["document", "note"]);
    const demo = await demoLogin(context.baseUrl);
    assert.equal((await api(context.baseUrl, demo, "/api/people", {method:"POST", body:"{}"})).response.status, 403);
    assert.ok(!(await api(context.baseUrl, demo, "/api/people")).body.people.some(person => person.id === parent));
  } finally {
    await stopServer(context);
  }
});

test("bill statements upload with bills, download intact and survive bill deletion", async () => {
  const context = await startServer();
  try {
    const cookie = await login(context.baseUrl);
    const request = (path, options) => api(context.baseUrl, cookie, "/api/" + path, options);
    const person = (await request("people", {method:"POST", body:JSON.stringify({name:"Dana"})})).body.person;
    const payload = {title:"Internet", due_date:"2027-01-15", category:"utility", amount:45, people:[{role:"payer", person_id:person.id}]};
    function statement(data) {
      const body = new FormData();
      body.set("bill", JSON.stringify(data));
      body.set("file", new Blob(["test statement"]), "internet.txt");
      return body;
    }
    const rejected = await request("bills/with-file", {method:"POST", body:statement({...payload, amount:-2})});
    assert.equal(rejected.response.status, 400);
    assert.equal(readdirSync(path.join(context.tempRoot,"files")).length,0);
    const result = await request("bills/with-file", {method:"POST", body:statement(payload)});
    assert.equal(result.response.status,201);
    const {bill, document} = result.body;
    assert.equal(document.bill_id,bill.id);
    assert.equal((await request("people")).body.links.find(l=>l.kind==="document").person_id,person.id);
    const file=await request("documents/"+document.id+"/download");
    assert.equal(await file.response.text(),"test statement");
    const second=await request("bills/"+bill.id+"/with-file",{method:"PATCH",body:statement({...payload,amount:48})});
    assert.equal(second.body.bill.amount,48);
    assert.equal((await request("documents")).body.documents.length,2);
    const change=await request("documents/"+document.id,{method:"PATCH",body:JSON.stringify({doc_type:"Receipt",bill_id:""})});
    assert.equal(change.body.document.type,"Receipt");
    assert.equal(change.body.document.bill_id,null);
    await request("bills/"+bill.id,{method:"DELETE"});
    const docs=(await request("documents")).body.documents;
    assert.equal(docs.length,2);
    assert.ok(docs.every(doc=>doc.bill_id===null));
  } finally {
    await stopServer(context);
  }
});

test("remembered login survives a process restart and devices can be revoked", async () => {
  let context = await startServer();
  try {
    await login(context.baseUrl);
    const loginResponse = await fetch(context.baseUrl + "/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "family_admin", password: "FamilyHub!2026", remember: true }),
    });
    const header = loginResponse.headers.get("set-cookie");
    assert.match(header, /Max-Age=7776000/);
    const cookie = header.split(";")[0];
    const stopped = new Promise(resolve => context.server.once("exit", resolve));
    context.server.kill("SIGTERM");
    await stopped;
    context = await startServer(context.tempRoot);
    const url = context.baseUrl;
    const bookmarkedLogin = await fetch(url + "/login", { headers: { cookie }, redirect: "manual" });
    assert.equal(bookmarkedLogin.headers.get("location"), "/");
    const other = await login(url);
    const devices = await api(url, cookie, "/api/devices");
    assert.equal(devices.response.status, 200);
    assert.equal(devices.body.devices.filter(row => row.current && row.remembered).length, 1);
    assert.ok(!JSON.stringify(devices.body).includes(cookie.split("=")[1]));
    assert.equal((await api(url, await demoLogin(url), "/api/devices", { method: "DELETE" })).response.status, 403);
    const current = devices.body.devices.find(row => row.current);
    assert.equal((await api(url, other, "/api/devices/" + current.id, { method: "DELETE" })).response.status, 204);
    assert.equal((await api(url, cookie, "/api/session")).response.status, 401);
    const third = await login(url);
    const all = await api(url, other, "/api/devices", { method: "DELETE" });
    assert.match(all.response.headers.get("set-cookie"), /Max-Age=0/);
    for (const session of [other, third]) assert.equal((await api(url, session, "/api/bills")).response.status, 401);
  } finally {
    await stopServer(context);
  }
});
