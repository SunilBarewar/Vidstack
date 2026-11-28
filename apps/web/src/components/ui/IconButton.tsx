import type { ButtonHTMLAttributes, ReactNode } from "react";

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> {
  /** Required: icon-only buttons need a name for screen readers. Also shown as a tooltip. */
  label: string;
  tone?: "default" | "danger";
  children: ReactNode;
}

/** A square, icon-only button with a 36px hit area. */
export function IconButton({
  label,
  tone = "default",
  className = "",
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={[
        "grid size-9 shrink-0 place-items-center rounded-lg text-fg-muted outline-none transition-colors",
        "focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
        tone === "danger"
          ? "hover:bg-danger-soft hover:text-danger"
          : "hover:bg-surface-muted hover:text-fg",
        className,
      ].join(" ")}
      {...props}
    >
      {children}
    </button>
  );
}
