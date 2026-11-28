import { useId, type InputHTMLAttributes, type ReactNode } from "react";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  label: string;
  /** Guidance shown under the field until there's an error. */
  hint?: ReactNode;
  error?: string;
  /** Content to the right of the label, such as a "Forgot password?" link. */
  labelAside?: ReactNode;
  /** Content inside the right edge of the input, such as a show-password button. */
  trailing?: ReactNode;
}

export function TextField({
  label,
  hint,
  error,
  labelAside,
  trailing,
  className = "",
  ...inputProps
}: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-fg">
          {label}
        </label>
        {labelAside}
      </div>

      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={[
            "h-11 w-full rounded-field border bg-surface px-3.5 text-[15px] text-fg",
            "placeholder:text-fg-subtle transition-[border-color,box-shadow] duration-150 outline-none",
            "focus:border-primary focus:ring-4 focus:ring-primary/15",
            error
              ? "border-danger focus:border-danger focus:ring-danger/15"
              : "border-border-strong hover:border-fg-subtle",
            trailing ? "pr-11" : "",
          ].join(" ")}
          {...inputProps}
        />
        {trailing && (
          <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>
        )}
      </div>

      {error ? (
        <p id={errorId} className="flex items-center gap-1.5 text-[13px] text-danger">
          <svg viewBox="0 0 16 16" className="size-3.5 shrink-0" fill="currentColor" aria-hidden>
            <path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm-.75 3.5h1.5v4.25h-1.5V4.5ZM8 11.75a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Z" />
          </svg>
          {error}
        </p>
      ) : (
        hint && (
          <p id={hintId} className="text-[13px] text-fg-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
