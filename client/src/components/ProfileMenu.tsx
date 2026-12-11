import { useEffect, useRef, useState } from "react";
import { DevicesDialog } from "./DevicesDialog";
import {
  MonitorSmartphone,
  ChevronDown,
  LogOut,
  UserPlus,
  Users,
} from "lucide-react";
import { api } from "../api";
import type { Controller } from "../features/app/useAppController";
import { FamilyDialog } from "./Family";

export function ProfileMenu({ c }: { c: Controller }) {
  const [open, toggle] = useState(false);
  const [family, showFamily] = useState<"add" | "manage" | null>(null);
  const [devices, showDevices] = useState(false);
  const [error, setError] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const demo = !!c.session?.demo;
  const name = demo ? "Demo" : (c.session?.username ?? "");
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) toggle(false);
    }
    function dismiss(e: KeyboardEvent) {
      if (e.key === "Escape") {
        toggle(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", dismiss);
    };
  }, [open]);
  function familyAction(action: "add" | "manage") {
    toggle(false);
    trigger.current?.focus();
    showFamily(action);
  }
  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" });
      location.assign("/login");
    } catch {
      setError("Couldn’t sign out. Try again.");
    }
  }
  return (
    <>
      <div className="profileMenu" ref={root}>
        <button
          className="profile"
          ref={trigger}
          aria-expanded={open}
          aria-controls="profileOptions"
          aria-label="Profile"
          onClick={() => toggle(!open)}
        >
          <span>{name[0]?.toUpperCase()}</span>
          {demo && "Demo"}
          <ChevronDown />
        </button>
        {open && (
          <div className="profileOptions" id="profileOptions">
            <div>
              <strong>{name}</strong>
              <small>{demo ? "Read-only demo" : "Household account"}</small>
            </div>
            {c.data!.people.some((p) => !p.archived) && (
              <label>
                Show records for
                <select
                  value={c.selected?.id ?? ""}
                  onChange={(e) => {
                    c.setFilter(e.target.value);
                    toggle(false);
                    trigger.current?.focus();
                  }}
                >
                  <option value="">Everyone</option>
                  {c
                    .data!.people.filter((p) => !p.archived)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.relationship ? " · " + p.relationship : ""}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {!demo && (
              <button
                className="choice"
                disabled={c.busy}
                onClick={() => familyAction("add")}
              >
                <UserPlus />
                Add person
              </button>
            )}
            <button
              className="choice"
              disabled={c.busy}
              onClick={() => familyAction("manage")}
            >
              <Users />
              {demo ? "View family" : "Manage family"}
            </button>
            {!demo && (
              <button
                className="choice"
                onClick={() => {
                  toggle(false);
                  trigger.current?.focus();
                  showDevices(true);
                }}
              >
                <MonitorSmartphone /> Signed-in devices
              </button>
            )}
            <button className="choice" onClick={logout}>
              <LogOut />
              {demo ? "Exit demo" : "Sign out"}
            </button>
            {error && <p role="alert">{error}</p>}
          </div>
        )}
      </div>
      {devices && <DevicesDialog onClose={() => showDevices(false)} />}
      {family && (
        <FamilyDialog
          c={c}
          adding={family === "add"}
          onClose={() => showFamily(null)}
        />
      )}
    </>
  );
}
