import { Brand } from "./ui";
import { FormEvent, useEffect, useState } from "react";
import { api } from "../api";

export function AuthPage() {
  const [setupRequired, setSetupRequired] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") === "1") {
      void enterDemo();
      return;
    }

    void api<{ setup_required: boolean }>("/auth/status")
      .then((status) => setSetupRequired(status.setup_required))
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Unable to check login status.",
        ),
      );
  }, []);

  async function enterDemo() {
    setBusy(true);
    setError("");
    try {
      await api("/auth/demo", { method: "POST" });
      window.location.href = "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed.");
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(setupRequired ? "/auth/setup" : "/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password, remember }),
      });
      window.location.href = "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
      setBusy(false);
    }
  }

  return (
    <main className="authShell">
      <section className="authPanel">
        <Brand />
        <div className="authCopy">
          <h1>{setupRequired ? "Welcome home" : "Welcome back"}</h1>
          <p>
            {setupRequired
              ? "Create a login for your household."
              : "Sign in to your household."}
          </p>
        </div>
        <form className="authForm" onSubmit={(event) => void submit(event)}>
          <label>
            <span>Username</span>
            <input
              name="username"
              minLength={setupRequired ? 3 : undefined}
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
            />
          </label>
          <label>
            <span>Password</span>
            <input
              name="password"
              placeholder={setupRequired ? "At least 12 characters" : undefined}
              minLength={setupRequired ? 12 : undefined}
              type="password"
              autoComplete={setupRequired ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <label className="checkField rememberDevice">
            <input
              type="checkbox"
              name="remember"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
            />
            <span>
              Keep me signed in on this device
              <small>
                Personal devices only. Expires after 90 days of inactivity or
                one year from sign-in.
              </small>
            </span>
          </label>
          {error && (
            <p className="formError" role="alert">
              {error}
            </p>
          )}
          <button className="authSubmit" type="submit" disabled={busy}>
            {setupRequired ? "Create account" : "Sign in"}
          </button>
          <button
            className="authDemo"
            type="button"
            onClick={() => void enterDemo()}
            disabled={busy}
          >
            Explore the read-only demo
          </button>
        </form>
      </section>
    </main>
  );
}
