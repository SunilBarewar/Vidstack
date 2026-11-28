import type { ComponentProps } from "react";
import { buttonClasses, type ButtonVariant } from "@/components/ui/buttonStyles";
import { Spinner } from "@/components/ui/Spinner";

interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  /** Shows a spinner, swaps the label for `loadingText` and blocks further clicks. */
  loading?: boolean;
  loadingText?: string;
  fullWidth?: boolean;
}

export function Button({
  variant = "primary",
  loading = false,
  loadingText,
  fullWidth = false,
  disabled,
  className = "",
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, fullWidth, className })}
      {...props}
    >
      {loading && <Spinner />}
      {loading && loadingText ? loadingText : children}
    </button>
  );
}
