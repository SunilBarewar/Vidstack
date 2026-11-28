export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-primary-fg shadow-sm shadow-primary/25 hover:bg-primary-hover active:translate-y-px",
  secondary: "border border-border-strong bg-surface text-fg hover:bg-surface-muted",
  ghost: "text-fg-muted hover:bg-surface-muted hover:text-fg",
  danger: "bg-danger text-danger-fg hover:opacity-90 active:translate-y-px",
};

/** The classes shared by `Button` and `ButtonLink`, so an action and a link look the same. */
export function buttonClasses({
  variant = "primary",
  fullWidth = false,
  className = "",
}: {
  variant?: ButtonVariant;
  fullWidth?: boolean;
  className?: string;
}): string {
  return [
    "inline-flex h-11 items-center justify-center gap-2 rounded-field px-4 text-sm font-semibold",
    "transition-colors duration-150 outline-none",
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
    "disabled:cursor-not-allowed disabled:opacity-60",
    variants[variant],
    fullWidth ? "w-full" : "",
    className,
  ].join(" ");
}
