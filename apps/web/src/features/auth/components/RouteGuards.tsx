import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "@/features/auth/context/AuthProvider";
import { Spinner } from "@/components/ui/Spinner";

function FullPageSpinner() {
  return (
    <div className="grid min-h-screen place-items-center text-fg-muted">
      <Spinner className="size-6" label="Checking your session" />
    </div>
  );
}

/** Only lets logged-in users through; others go to /login and come back afterwards. */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") return <FullPageSpinner />;
  if (status === "anonymous") {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}

/**
 * Keeps logged-in users off the login and register pages. This is also what moves the user
 * on after they log in or register: the session flips to authenticated, and they're sent back
 * to the page that asked them to log in (or home).
 */
export function RedirectIfAuthenticated() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") return <FullPageSpinner />;
  if (status === "authenticated") {
    const from = (location.state as { from?: string } | null)?.from ?? "/";
    return <Navigate to={from} replace />;
  }
  return <Outlet />;
}
