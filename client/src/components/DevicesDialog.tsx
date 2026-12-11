import { useEffect, useRef, useState } from "react";
import { MonitorSmartphone } from "lucide-react";
import { api, ApiError } from "../api";

type Device = {
  id: string;
  device: string;
  current: boolean;
  remembered: boolean;
  lastSeen: number;
};

export function DevicesDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);

  function failure(err: unknown) {
    if (err instanceof ApiError && err.status === 401)
      location.replace("/login");
    else setError("Couldn’t update devices. Close and try again.");
  }

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    void api<{ devices: Device[] }>("/api/devices")
      .then((result) => setDevices(result.devices))
      .catch(failure)
      .finally(() => setBusy(false));
    return () => element.close();
  }, []);

  async function revoke(device?: Device) {
    if (
      !confirm(
        device
          ? "Sign out " + device.device + "?"
          : "Sign out everywhere, including this browser?",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await api("/api/devices" + (device ? "/" + device.id : ""), {
        method: "DELETE",
      });
      if (!device || device.current) location.replace("/login");
      else setDevices((items) => items.filter((item) => item.id !== device.id));
    } catch (err) {
      failure(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="entityModal devicesDialog"
      onCancel={onClose}
      aria-labelledby="devicesTitle"
    >
      <div className="modalHeader">
        <h2 id="devicesTitle">
          <MonitorSmartphone /> Signed-in devices
        </h2>
        <button className="iconAction" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>
      {busy && !devices.length && <p role="status">Loading devices…</p>}
      {devices.map((device) => (
        <div className="sessionRow" key={device.id}>
          <div>
            <strong>{device.device}</strong>
            <small>
              {device.current
                ? "This browser"
                : "Last active " +
                  new Date(device.lastSeen).toLocaleString(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
            </small>
            <small>
              {device.remembered ? "Kept signed in" : "Temporary session"}
            </small>
          </div>
          <button
            className="actionButton quiet"
            disabled={busy}
            onClick={() => revoke(device)}
          >
            Sign out
          </button>
        </div>
      ))}
      {error && (
        <p className="formError" role="alert">
          {error}
        </p>
      )}
      <div className="modalActions">
        <button
          className="actionButton quiet"
          disabled={busy}
          onClick={() => revoke()}
        >
          Sign out everywhere
        </button>
      </div>
    </dialog>
  );
}
