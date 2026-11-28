import { useUppyEvent, useUppyState } from "@uppy/react";
import { useEffect, useState } from "react";
import { IconButton } from "@/components/ui/IconButton";
import { DropZone } from "@/features/uploads/components/DropZone";
import { AlertCircleIcon, CloseIcon } from "@/features/uploads/components/icons";
import { UploadCard } from "@/features/uploads/components/UploadCard";
import { useSavedBytes } from "@/features/uploads/hooks/useSavedBytes";
import { createUppy } from "@/features/uploads/lib/createUppy";
import { fileStatus } from "@/features/uploads/utils/fileStatus";

/**
 * Uploads one video: pick or drop it, check it, then start the upload, with pause, resume,
 * retry and cancel. Uppy runs the transfer; every piece of UI here is our own.
 *
 * Self-contained on purpose, so it can later move into a dialog unchanged.
 */
export function VideoUploader() {
  // One Uppy instance for the component's lifetime.
  const [uppy] = useState(createUppy);
  const file = useUppyState(uppy, (state) => Object.values(state.files)[0]);
  const savedBytes = useSavedBytes(uppy);
  const [error, setError] = useState<string | null>(null);

  // Files Uppy refused: wrong type or too big.
  useUppyEvent(uppy, "restriction-failed", (rejected, reason) => {
    setError(rejected?.name ? `${rejected.name}: ${reason.message}` : reason.message);
  });

  useLeaveWarning(file !== undefined && fileStatus(file) === "uploading");

  function handleFiles(files: File[]) {
    const [video] = files;
    if (files.length > 1 || !video) {
      setError("Choose one video at a time.");
      return;
    }
    setError(null);
    uppy.addFile({ name: video.name, type: video.type, data: video, source: "local" });
  }

  return (
    <div className="flex flex-col gap-5">
      {file ? (
        <UploadCard uppy={uppy} file={file} savedBytes={savedBytes} />
      ) : (
        <DropZone onFiles={handleFiles} />
      )}

      {error && !file && (
        <div
          role="alert"
          className="animate-fade-up flex items-start gap-3 rounded-card border border-danger/30 bg-danger-soft px-4 py-3 text-danger"
        >
          <AlertCircleIcon className="mt-0.5 size-5 shrink-0" />
          <p className="min-w-0 flex-1 text-sm font-medium">{error}</p>
          <IconButton
            label="Dismiss"
            tone="danger"
            className="-mt-1.5 -mr-2"
            onClick={() => setError(null)}
          >
            <CloseIcon />
          </IconButton>
        </div>
      )}
    </div>
  );
}

/** Asks the browser to confirm before closing the tab while an upload is running. */
function useLeaveWarning(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);
}
