import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";

interface ConfirmDialogProps {
  title: string;
  /** What will happen. Replaced by `error` if the action fails. */
  description: ReactNode;
  confirmLabel: string;
  /** Label for the confirm button while `loading`. */
  loadingLabel?: string;
  cancelLabel?: string;
  /** Styles the confirm button as destructive. */
  danger?: boolean;
  /** Shows a spinner and blocks every way of closing, while the action runs. */
  loading?: boolean;
  /** Shown instead of the description when the action failed. */
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * A modal that asks for confirmation before something that can't be undone. It is open for as long
 * as it is rendered: render it when the question is asked, and stop rendering it to close it.
 *
 * It uses the browser's own `<dialog>`, which already traps focus inside, closes on Escape, dims
 * the page behind and gives the page back to the right element afterwards. Focus starts on the
 * cancel button, so pressing Enter by reflex doesn't confirm.
 */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  loadingLabel,
  cancelLabel = "Cancel",
  danger = false,
  loading = false,
  error = null,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/click-events-have-key-events -- The backdrop click is only a mouse shortcut; the keyboard way to close is Escape, handled by `onCancel` below.
    <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      // Escape: let the owner close it, and never while the action is running.
      onCancel={(event) => {
        event.preventDefault();
        if (!loading) onCancel();
      }}
      // A click on the dimmed backdrop lands on the dialog element itself, not on its content.
      onClick={(event) => {
        if (event.target === event.currentTarget && !loading) onCancel();
      }}
      className="animate-fade-up m-auto w-[calc(100%-2rem)] max-w-md rounded-card border border-border bg-surface p-6 text-fg shadow-card backdrop:bg-black/50"
    >
      <h2 id={titleId} className="text-lg font-semibold tracking-tight">
        {title}
      </h2>
      <div
        id={descriptionId}
        role={error ? "alert" : undefined}
        className={`mt-2 text-sm ${error ? "font-medium text-danger" : "text-fg-muted"}`}
      >
        {error ?? description}
      </div>

      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" autoFocus disabled={loading} onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button
          variant={danger ? "danger" : "primary"}
          loading={loading}
          loadingText={loadingLabel}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}
