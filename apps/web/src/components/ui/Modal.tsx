import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconButton } from "@/components/ui/IconButton";
import { CloseIcon } from "@/components/ui/icons";

interface ModalProps {
  title: string;
  children: ReactNode;
  onClose: () => void;
}

/**
 * A modal with a title and a close button, for content a person works in. It is open for as long
 * as it is rendered. Like `ConfirmDialog` it uses the browser's own `<dialog>`, so focus stays
 * inside, Escape closes it and focus returns to where it was.
 */
export function Modal({ title, children, onClose }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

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
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // A click on the dimmed backdrop lands on the dialog element itself, not on its content.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="animate-fade-up m-auto w-[calc(100%-2rem)] max-w-lg rounded-card border border-border bg-surface p-6 text-fg shadow-card backdrop:bg-black/50"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        <IconButton label="Close" className="-mt-1.5 -mr-2" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </div>
      <div className="mt-4">{children}</div>
    </dialog>
  );
}
