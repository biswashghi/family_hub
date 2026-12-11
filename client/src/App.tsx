import { HouseholdView } from "./views/HouseholdView";
import { AuthPage } from "./components/AuthPage";
import { EntityModal } from "./components/EntityModal";
import { Shell } from "./components/ui";
import { useAppController } from "./features/app/useAppController";
import { Collection } from "./views/Collection";
import { TodayView } from "./views/TodayView";
import { X } from "lucide-react";

export function App() {
  return location.pathname === "/login" ? <AuthPage /> : <AuthenticatedApp />;
}

function AuthenticatedApp() {
  const c = useAppController();
  if (c.error)
    return (
      <main className="center" role="alert">
        {c.error}
        <button className="primary" onClick={() => location.reload()}>
          Retry
        </button>
      </main>
    );
  if (!c.data)
    return (
      <main className="center" role="status">
        Loading your household…
      </main>
    );
  return (
    <>
      <Shell c={c}>
        {c.view === "today" ? (
          <TodayView c={c} />
        ) : c.view === "home" ? (
          <HouseholdView c={c} />
        ) : (
          <Collection key={c.view} c={c} />
        )}
      </Shell>
      {c.modal && <EntityModal c={c} modal={c.modal} />}
      {!c.modal && (c.failure || c.feedback) && (
        <div className="toast" role="status">
          {c.failure || c.feedback}
          {c.failure && (
            <button onClick={c.clearFailure} aria-label="Dismiss">
              <X />
            </button>
          )}
        </div>
      )}
    </>
  );
}
