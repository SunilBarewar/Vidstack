import { NavLink, Outlet } from "react-router";
import { AppHeader } from "@/components/layout/AppHeader";
import { AccountMenu } from "@/features/auth";

const links = [
  { to: "/", label: "Videos", end: true },
  { to: "/upload", label: "Upload", end: false },
  { to: "/settings", label: "Settings", end: false },
];

/** The shell around every signed-in page: the header with its navigation, then the page. */
export function AppLayout() {
  return (
    <div className="min-h-screen">
      <AppHeader
        nav={links.map(({ to, label, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              [
                "rounded-lg px-3 py-2 text-sm font-medium outline-none transition-colors",
                "focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                  ? "bg-surface-muted text-fg"
                  : "text-fg-muted hover:bg-surface-muted/60 hover:text-fg",
              ].join(" ")
            }
          >
            {label}
          </NavLink>
        ))}
        actions={<AccountMenu />}
      />
      <Outlet />
    </div>
  );
}
