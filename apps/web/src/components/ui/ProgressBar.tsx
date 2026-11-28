interface ProgressBarProps {
  /** 0–100. */
  value: number;
  label: string;
  tone?: "primary" | "success" | "danger" | "muted";
  className?: string;
}

const tones = {
  primary: "bg-primary",
  success: "bg-success",
  danger: "bg-danger",
  muted: "bg-fg-subtle",
};

export function ProgressBar({ value, label, tone = "primary", className = "" }: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-surface-muted ${className}`}>
      <progress className="sr-only" aria-label={label} value={Math.round(clamped)} max={100} />
      <div
        aria-hidden
        className={`h-full rounded-full transition-[width] duration-300 ease-out ${tones[tone]}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
