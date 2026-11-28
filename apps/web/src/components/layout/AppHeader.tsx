import type { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";

interface AppHeaderProps {
  /** Page links. On a phone they drop to their own row under the logo. */
  nav?: ReactNode;
  /** Sits on the right, e.g. the account menu. */
  actions?: ReactNode;
}

/** The sticky top bar for signed-in pages. */
export function AppHeader({ nav, actions }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-canvas/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 px-4 sm:h-16 sm:flex-nowrap sm:px-6">
        <div className="flex h-14 items-center sm:h-auto">
          <Logo className="text-primary [&>span:last-child]:text-fg" />
        </div>
        {nav && (
          <nav
            aria-label="Main"
            className="order-last -mx-2 flex w-full gap-1 pb-2 sm:order-none sm:mx-0 sm:w-auto sm:pb-0"
          >
            {nav}
          </nav>
        )}
        {actions && <div className="ml-auto flex h-14 items-center sm:h-auto">{actions}</div>}
      </div>
    </header>
  );
}
