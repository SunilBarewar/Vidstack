import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/features/auth/context/AuthProvider";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (
    ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase() ||
    "?"
  );
}

/** Who's signed in, plus a log-out button. */
export function AccountMenu() {
  const { account, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  if (!account) return null;

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      setLoggingOut(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="grid size-9 place-items-center rounded-full bg-primary text-[13px] font-semibold text-primary-fg"
        >
          {initials(account.name)}
        </span>
        <div className="hidden leading-tight sm:block">
          <p className="text-sm font-medium text-fg">{account.name}</p>
          <p className="text-[12px] text-fg-muted">{account.email}</p>
        </div>
      </div>
      <span aria-hidden className="hidden h-6 w-px bg-border sm:block" />
      <Button
        variant="ghost"
        onClick={handleLogout}
        loading={loggingOut}
        loadingText="Logging out…"
      >
        Log out
      </Button>
    </div>
  );
}
