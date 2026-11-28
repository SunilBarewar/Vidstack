import { useId, useRef, useState, type DragEvent } from "react";
import { Button } from "@/components/ui/Button";
import { UploadCloudIcon } from "@/features/uploads/components/icons";
import { MAX_VIDEO_BYTES } from "@/features/uploads/lib/createUppy";
import { formatBytes } from "@/features/uploads/utils/format";

interface DropZoneProps {
  /** Every file the user dropped or picked. The caller decides what to accept. */
  onFiles: (files: File[]) => void;
}

/**
 * Where a video is added: drag it onto the zone, click anywhere on it (it labels the hidden
 * file input), or use the button, which is the keyboard path.
 */
export function DropZone({ onFiles }: DropZoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  // Counts nested dragenter/dragleave pairs, so hovering child elements doesn't flicker.
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);

  function handleDragEnter(event: DragEvent) {
    event.preventDefault();
    dragDepth.current += 1;
    setDragging(true);
  }

  function handleDragLeave(event: DragEvent) {
    event.preventDefault();
    dragDepth.current -= 1;
    if (dragDepth.current <= 0) setDragging(false);
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length) onFiles(files);
  }

  return (
    <>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Dropping files is pointer-only by nature; the button inside gives keyboard users the same action. */}
      <label
        htmlFor={inputId}
        onDragEnter={handleDragEnter}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={[
          "group flex cursor-pointer flex-col items-center rounded-card border-2 border-dashed px-6 py-14 text-center transition-colors duration-150 sm:py-16",
          dragging
            ? "border-primary bg-primary-soft"
            : "border-border-strong bg-surface hover:border-primary/60 hover:bg-primary-soft/40",
        ].join(" ")}
      >
        <div
          className={[
            "grid size-16 place-items-center rounded-2xl bg-primary-soft text-primary-text transition-transform duration-200 group-hover:-translate-y-0.5",
            dragging ? "scale-110" : "",
          ].join(" ")}
        >
          <UploadCloudIcon className="size-7" />
        </div>

        <p className="mt-5 text-lg font-semibold text-fg">
          {dragging ? "Drop to start uploading" : "Drag and drop a video here"}
        </p>
        <p className="mt-1.5 text-sm text-fg-muted">
          Any video format, up to {formatBytes(MAX_VIDEO_BYTES)}. The upload starts right away.
        </p>

        <Button
          className="mt-6"
          onClick={(event) => {
            // Stop the label from opening the picker a second time.
            event.preventDefault();
            inputRef.current?.click();
          }}
        >
          Choose a video
        </Button>
      </label>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="video/*"
        hidden
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length) onFiles(files);
          // Reset so picking the same file again still fires a change.
          event.target.value = "";
        }}
      />
    </>
  );
}
