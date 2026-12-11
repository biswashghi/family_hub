import { loadHousehold, type Household } from "./household";
import { useEffect, useState } from "react";
import {
  api,
  billAmount,
  ApiError,
  type Session,
  type Environment,
} from "../../api";
import {
  NAV,
  kinds,
  matches,
  type Kind,
  type Entry,
  type ModalState,
  type ViewName,
} from "../../types";

function currentView(hash: string): ViewName {
  if (hash === "#notes" || hash.startsWith("#home/")) return "home";
  return NAV.find((n) => n.view === hash.slice(1))?.view ?? "today";
}

export function useAppController() {
  const [data, setData] = useState<Household>();
  const [filter, setFilter] = useState("");
  const selected = data?.people.find((p) => p.id === filter && !p.archived);
  function includes(kind: Kind, id: string) {
    return (
      !selected ||
      !!data?.assignments(kind, id).some((l) => l.person_id === selected.id)
    );
  }
  function searchEntries(query: string, view?: ViewName) {
    const text = query.trim().toLowerCase();
    return (
      data?.entries.filter(
        (e) =>
          (!view || kinds[e.kind].view === view) &&
          includes(e.kind, e.item.id) &&
          (!text ||
            matches(e, text) ||
            data.description(e.kind, e.item.id).toLowerCase().includes(text)),
      ) ?? []
    );
  }
  const [hash, setHash] = useState(location.hash);
  const view = currentView(hash);
  const [session, setSession] = useState<Session>();
  const [environment, setEnvironment] = useState<Environment>();

  const [error, setError] = useState("");
  const [modal, setModal] = useState<ModalState | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [failure, setFailure] = useState("");

  function loadError(err: unknown) {
    if (err instanceof ApiError && err.status === 401)
      location.assign("/login");
    else
      setError(
        err instanceof Error ? err.message : "Unable to load Family Hub.",
      );
  }
  useEffect(() => {
    let active = true;
    Promise.all([
      api<Session>("/api/session"),
      api<Environment>("/api/environment"),
      loadHousehold(),
    ])
      .then(([user, env, result]) => {
        if (active) {
          setSession(user);
          setEnvironment(env);
          setData(result);
        }
      })
      .catch((err) => {
        if (active) loadError(err);
      });
    const navigate = () => {
      setHash(location.hash);
      window.scrollTo(0, 0);
    };
    function checkSession() {
      if (document.visibilityState !== "visible") return;
      void api<Session>("/api/session").catch((err) => {
        if (err instanceof ApiError && err.status === 401)
          location.replace("/login");
      });
    }
    document.addEventListener("visibilitychange", checkSession);
    window.addEventListener("hashchange", navigate);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", checkSession);
      window.removeEventListener("hashchange", navigate);
    };
  }, []);
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 2800);
    return () => clearTimeout(timer);
  }, [feedback]);

  function open(next: ModalState | null) {
    if (busy) return;
    setFailure("");
    setModal(next);
  }
  async function mutate(
    kind: Kind,
    action: () => Promise<unknown>,
    message = "Changes saved",
  ) {
    if (busy || session?.demo) return false;
    setBusy(true);
    setFailure("");
    setFeedback("");
    try {
      await action();
      setModal(null);
      setFeedback(message);
      await loadHousehold(data, kind).then(setData).catch(loadError);
      return true;
    } catch (err) {
      setFailure(err instanceof Error ? err.message : "Unable to save.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  function update(entry: Entry, body: object, message: string) {
    return mutate(
      entry.kind,
      () =>
        api(`/api/${entry.kind}s/${entry.item.id}`, {
          method: "PATCH",
          body: JSON.stringify(
            entry.kind === "bill"
              ? {
                  ...body,
                  expected_due_date: entry.item.due_date,
                  expected_status: entry.item.status,
                }
              : body,
          ),
        }),
      message,
    );
  }
  function complete(entry: Entry) {
    if (entry.kind === "task")
      return mutate(
        entry.kind,
        () => api(`/api/tasks/${entry.item.id}/complete`, { method: "POST" }),
        "Task completed",
      );
    if (entry.kind === "bill" && billAmount(entry.item).source !== "confirmed")
      return open({ ...entry, mode: "edit", payment: true });
    if (entry.kind === "bill" && confirm(`Mark ${entry.item.title} as paid?`))
      return update(entry, { status: "paid" }, "Bill marked paid");
  }
  return {
    selected,
    setFilter,
    includes,
    searchEntries,
    refreshFamily: async () => setData(await loadHousehold(data, "person")),
    view,
    hash,
    session,
    environment,
    data,
    error,
    modal,
    open,
    busy,
    feedback,
    failure,
    mutate,
    update,
    complete,
    clearFailure: () => setFailure(""),
    locked: busy || !!session?.demo,
  };
}
export type Controller = ReturnType<typeof useAppController>;
