import type { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";

/** The sticky top bar for signed-in pages. `actions` sits on the right, e.g. the account menu. */
export function AppHeader({ actions }: { actions?: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-canvas/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo className="text-primary [&>span:last-child]:text-fg" />
        {actions}
      </div>
    </header>
  );
}
