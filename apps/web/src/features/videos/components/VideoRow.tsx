import { ButtonLink } from "@/components/ui/ButtonLink";
import { CheckCircleIcon, FilmIcon } from "@/components/ui/icons";
import type { Video } from "@/features/videos/api/videos";
import { StatusBadge } from "@/features/videos/components/StatusBadge";
import { formatBytes, formatDateTime } from "@/lib/format";

/** One video: what it is, how big, when, and where it stands. */
export function VideoRow({ video }: { video: Video }) {
  const unfinished = video.status === "UPLOADING";
  const ready = video.status === "READY";
  const failed = video.status === "FAILED";
  // Only an upload that finished has a time to show; an unfinished or cancelled one doesn't.
  const when = video.uploadedAt
    ? `Uploaded ${formatDateTime(video.uploadedAt)}`
    : `Started ${formatDateTime(video.createdAt)}`;

  return (
    <li className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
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
        {unfinished && (
          <ButtonLink to="/upload" variant="secondary" className="h-9 shrink-0 px-3">
            Continue<span className="sr-only"> uploading {video.title}</span>
          </ButtonLink>
        )}
      </div>
    </li>
  );
}
