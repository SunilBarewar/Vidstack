import type { Body, Meta, UppyFile } from "@uppy/core";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { AlertCircleIcon, CheckCircleIcon, FilmIcon } from "@/components/ui/icons";
import type { VideoUppy } from "@/features/uploads/lib/createUppy";
import { bytesUploaded, fileStatus, type FileStatus } from "@/features/uploads/utils/fileStatus";
import { formatBytes, formatDuration } from "@/lib/format";

interface UploadCardProps {
  uppy: VideoUppy;
  file: UppyFile<Meta, Body>;
  /** Bytes S3 has stored from finished parts. What a paused upload really has. */
  savedBytes: number;
  /** Set when this video matches an earlier, unfinished upload that starting will continue. */
  resume?: { savedBytes: number };
  /** Still looking for an earlier upload of this video, so starting now could duplicate it. */
  checking?: boolean;
}

const tile: Record<FileStatus, string> = {
  queued: "bg-primary-soft text-primary-text",
  uploading: "bg-primary-soft text-primary-text",
  paused: "bg-surface-muted text-fg-muted",
  complete: "bg-success-soft text-success",
  failed: "bg-danger-soft text-danger",
};

const pill: Record<FileStatus, { label: string; className: string }> = {
  queued: { label: "Ready", className: "bg-primary-soft text-primary-text" },
  uploading: { label: "Uploading", className: "bg-primary-soft text-primary-text" },
  paused: { label: "Paused", className: "bg-surface-muted text-fg-muted" },
  complete: { label: "Uploaded", className: "bg-success-soft text-success" },
  failed: { label: "Failed", className: "bg-danger-soft text-danger" },
};

/** The one video being uploaded: its progress, and the actions that fit its state. */
export function UploadCard({ uppy, file, savedBytes, resume, checking = false }: UploadCardProps) {
  const status = fileStatus(file);
  const name = file.name ?? "Untitled video";
  const total = file.size ?? 0;
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  // From clicking "Start upload" until Uppy reports the upload has begun.
  const [startClicked, setStartClicked] = useState(false);
  const starting = startClicked && status === "queued";

  // While paused, show only what S3 has kept; bytes of unfinished parts are sent again.
  // When continuing, Uppy's own count only catches up once the first part reports progress, so
  // never show less than was already saved.
  const shownBytes =
    status === "paused"
      ? Math.min(savedBytes, total)
      : Math.max(bytesUploaded(file), resume?.savedBytes ?? 0);
  const percent =
    status === "complete" ? 100 : total > 0 ? Math.floor((shownBytes / total) * 100) : 0;
  const resumePercent =
    resume && total > 0 ? Math.min(100, Math.floor((resume.savedBytes / total) * 100)) : 0;

  return (
    <section
      aria-label={`Upload of ${name}`}
      className="animate-fade-up overflow-hidden rounded-card border border-border bg-surface shadow-card"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <div className={`grid size-12 shrink-0 place-items-center rounded-xl ${tile[status]}`}>
            {status === "complete" ? (
              <CheckCircleIcon className="size-6" />
            ) : status === "failed" ? (
              <AlertCircleIcon className="size-6" />
            ) : (
              <FilmIcon className="size-6" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-fg" title={name}>
              {name}
            </p>
            <p className="mt-0.5 text-[13px] text-fg-muted">{formatBytes(total)}</p>
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${pill[status].className}`}
          >
            {pill[status].label}
          </span>
        </div>

        {status === "queued" && !resume && (
          <p className="mt-5 text-[13px] text-fg-muted" aria-live="polite">
            {checking
              ? "Checking for an earlier upload of this video…"
              : "Check this is the right video, then start the upload. You can pause or cancel it once it's running."}
          </p>
        )}

        {status === "queued" && resume && (
          <div className="mt-5" aria-live="polite">
            <p className="text-sm font-medium text-fg">This video was already partly uploaded.</p>
            <div className="mt-3 flex items-center gap-3">
              <ProgressBar
                value={resumePercent}
                label={`${resumePercent}% of ${name} is already saved`}
                className="h-2 flex-1"
              />
              <span className="w-10 text-right text-[13px] font-medium text-fg-muted tabular-nums">
                {resumePercent}%
              </span>
            </div>
            <p className="mt-2 text-[13px] text-fg-muted">
              {formatBytes(resume.savedBytes)} of {formatBytes(total)} saved. Continuing only sends
              the rest.
            </p>
          </div>
        )}

        {status !== "complete" && status !== "queued" && (
          <div className="mt-5">
            <div className="flex items-center gap-3">
              <ProgressBar
                value={status === "failed" ? 100 : percent}
                tone={status === "failed" ? "danger" : status === "paused" ? "muted" : "primary"}
                label={`Upload progress for ${name}`}
                className="h-2 flex-1"
              />
              <span className="w-10 text-right text-[13px] font-medium text-fg-muted tabular-nums">
                {status === "failed" ? "" : `${percent}%`}
              </span>
            </div>
            <p
              className={`mt-2 text-[13px] ${status === "failed" ? "text-danger" : "text-fg-muted"}`}
              aria-live="polite"
            >
              {describe(status, file, shownBytes, total)}
            </p>
          </div>
        )}
      </div>

      <footer className="border-t border-border bg-surface-muted/50 px-5 py-4 sm:px-6">
        {confirmingCancel ? (
          <CancelConfirm
            name={name}
            onKeep={() => setConfirmingCancel(false)}
            onCancel={() => uppy.cancelAll()}
          />
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {status === "complete" && (
              <>
                <p className="mr-auto text-sm font-medium text-success" aria-live="polite">
                  Your video is uploaded.
                </p>
                <ButtonLink to="/" variant="secondary">
                  View my videos
                </ButtonLink>
                <Button onClick={() => uppy.clear()}>Upload another video</Button>
              </>
            )}
            {status === "failed" && (
              <>
                <Button variant="ghost" onClick={() => uppy.cancelAll()}>
                  Choose a different video
                </Button>
                <Button onClick={() => void uppy.retryUpload(file.id)}>Try again</Button>
              </>
            )}
            {status === "queued" && (
              <>
                {/* Nothing is on S3 yet, so removing needs no confirmation. */}
                <Button
                  variant="ghost"
                  disabled={starting}
                  onClick={() => uppy.removeFile(file.id)}
                >
                  Choose a different video
                </Button>
                <Button
                  loading={starting}
                  loadingText="Starting…"
                  disabled={checking}
                  onClick={() => {
                    setStartClicked(true);
                    // Failures land on the file as `error` and show as the failed state.
                    uppy.upload().catch(() => setStartClicked(false));
                  }}
                >
                  {resume ? "Continue upload" : "Start upload"}
                </Button>
              </>
            )}
            {(status === "uploading" || status === "paused") && (
              <>
                <Button variant="ghost" onClick={() => setConfirmingCancel(true)}>
                  Cancel upload
                </Button>
                {status === "paused" ? (
                  <Button onClick={() => uppy.pauseResume(file.id)}>Resume</Button>
                ) : (
                  <Button variant="secondary" onClick={() => uppy.pauseResume(file.id)}>
                    Pause
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </footer>
    </section>
  );
}

function describe(status: FileStatus, file: UppyFile<Meta, Body>, shown: number, total: number) {
  switch (status) {
    case "queued":
      return "Ready to upload";
    case "uploading": {
      const eta = secondsLeft(total, shown, file.progress.uploadStarted);
      const left =
        eta === null ? "" : eta < 2 ? " · Almost done" : ` · About ${formatDuration(eta)} left`;
      return `${formatBytes(shown)} of ${formatBytes(total)}${left}`;
    }
    case "paused":
      return `${formatBytes(shown)} of ${formatBytes(total)} saved. Resume to continue from here.`;
    case "failed":
      return file.error ? `Upload failed: ${file.error}` : "Upload failed.";
    case "complete":
      return "";
  }
}

/** Average speed since the upload started → remaining time. `null` until there's data. */
function secondsLeft(total: number, uploaded: number, started: number | null): number | null {
  if (!started || uploaded <= 0) return null;
  const elapsed = (Date.now() - started) / 1000;
  if (elapsed < 1) return null;
  return (total - uploaded) / (uploaded / elapsed);
}

function CancelConfirm({
  name,
  onKeep,
  onCancel,
}: {
  name: string;
  onKeep: () => void;
  onCancel: () => void;
}) {
  const keepRef = useRef<HTMLButtonElement>(null);
  // Start on the safe choice.
  useEffect(() => keepRef.current?.focus(), []);

  return (
    <div
      role="alertdialog"
      aria-labelledby="cancel-upload-title"
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <p id="cancel-upload-title" className="truncate text-sm font-semibold">
          Cancel the upload of {name}?
        </p>
        <p className="text-[13px] text-fg-muted">The parts uploaded so far will be deleted.</p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button ref={keepRef} variant="secondary" onClick={onKeep}>
          Keep uploading
        </Button>
        <Button variant="danger" onClick={onCancel}>
          Cancel upload
        </Button>
      </div>
    </div>
  );
}
