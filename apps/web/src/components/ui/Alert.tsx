import type { ReactNode } from "react";

interface AlertProps {
  tone?: "danger" | "success";
  children: ReactNode;
}

const tones = {
  danger: "border-danger/30 bg-danger-soft text-danger",
  success: "border-success/30 bg-success-soft text-success",
};

/** A message about the whole form, such as a failed login. Announced to screen readers. */
export function Alert({ tone = "danger", children }: AlertProps) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={`animate-fade-up rounded-field border px-3.5 py-3 text-sm font-medium ${tones[tone]}`}
    >
      {children}
    </div>
  );
}
