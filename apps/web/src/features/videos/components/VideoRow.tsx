import { useState } from "react";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { IconButton } from "@/components/ui/IconButton";
import { CheckCircleIcon, FilmIcon, PlayIcon, TrashIcon } from "@/components/ui/icons";
import type { Video } from "@/features/videos/api/videos";
import { StatusBadge } from "@/features/videos/components/StatusBadge";
import { canDeleteVideo } from "@/features/videos/utils/status";
import { ApiError } from "@/lib/api";
import { formatBytes, formatDateTime } from "@/lib/format";

interface VideoRowProps {
  video: Video;
  /** Deletes the video. Rejects if it couldn't be deleted. */
  onDelete: (id: string) => Promise<void>;
}

/** One video: what it is, how big, when, and where it stands. */
export function VideoRow({ video, onDelete }: VideoRowProps) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const unfinished = video.status === "UPLOADING";
  const ready = video.status === "READY";
  const failed = video.status === "FAILED";
  const deletable = canDeleteVideo(video.status);
  // Only an upload that finished has a time to show; an unfinished or cancelled one doesn't.
  const when = video.uploadedAt
    ? `Uploaded ${formatDateTime(video.uploadedAt)}`
    : `Started ${formatDateTime(video.createdAt)}`;

  async function confirmDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      // On success the video leaves the list, which removes this row.
      await onDelete(video.id);
    } catch (error) {
      // The API words its refusals for people ("This video is being processed…"). Anything else
      // is a network or server problem the person can only retry.
      setDeleteError(
        error instanceof ApiError && error.status === 409
          ? error.message
          : "We couldn't delete this video. Try again.",
      );
      setDeleting(false);
    }
  }

  return (
    <li className="px-4 py-4 sm:px-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div
            className={`grid size-11 shrink-0 place-items-center rounded-xl ${
              ready
                ? "bg-success-soft text-success"
                : failed
                  ? "bg-danger-soft text-danger"
                  : "bg-primary-soft text-primary-text"
            }`}
          >
            {ready ? <CheckCircleIcon className="size-5" /> : <FilmIcon className="size-5" />}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-fg" title={video.title}>
              {video.title}
            </p>
            <p className="mt-0.5 truncate text-[13px] text-fg-muted" title={video.filename}>
              {video.filename} · {formatBytes(video.sizeBytes)}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pl-15 sm:justify-end sm:pl-0">
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <StatusBadge status={video.status} />
            <p className="text-[12px] text-fg-subtle">{when}</p>
            {failed && video.failureReason && (
              <p className="max-w-64 truncate text-[12px] text-danger" title={video.failureReason}>
                {video.failureReason}
              </p>
            )}
          </div>
          {ready && (
            <ButtonLink
              to={`/videos/${encodeURIComponent(video.id)}`}
              variant="secondary"
              className="h-9 shrink-0 gap-1.5 px-3"
            >
              <PlayIcon className="size-4" />
              Watch<span className="sr-only"> {video.title}</span>
            </ButtonLink>
          )}
          {unfinished && (
            <ButtonLink to="/upload" variant="secondary" className="h-9 shrink-0 px-3">
              Continue<span className="sr-only"> uploading {video.title}</span>
            </ButtonLink>
          )}
          {deletable && (
            <IconButton
              label={`Delete ${video.title}`}
              tone="danger"
              onClick={() => setConfirming(true)}
            >
              <TrashIcon />
            </IconButton>
          )}
        </div>
      </div>

      {confirming && (
        <ConfirmDialog
          title={`Delete "${video.title}"?`}
          description="This deletes the video and all its converted versions for good. It can't be undone."
          confirmLabel="Delete video"
          loadingLabel="Deleting…"
          cancelLabel="Keep it"
          danger
          loading={deleting}
          error={deleteError}
          onConfirm={() => void confirmDelete()}
          onCancel={() => {
            setConfirming(false);
            setDeleteError(null);
          }}
        />
      )}
    </li>
  );
}
