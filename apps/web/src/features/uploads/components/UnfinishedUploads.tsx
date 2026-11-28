import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { FilmIcon } from "@/features/uploads/components/icons";
import { formatBytes } from "@/features/uploads/utils/format";
import type { ResumableUpload } from "@/features/uploads/utils/matchUpload";

interface UnfinishedUploadsProps {
  uploads: ResumableUpload[];
  onDiscard: (uploadId: string) => Promise<void>;
}

const startedAt = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/**
 * Uploads that were interrupted. The video itself can't be remembered by the browser, so this
 * asks the person to choose the same file again, which then continues from the saved parts.
 */
export function UnfinishedUploads({ uploads, onDiscard }: UnfinishedUploadsProps) {
  const many = uploads.length > 1;

  return (
    <section
      aria-labelledby="unfinished-title"
      className="animate-fade-up overflow-hidden rounded-card border border-primary/40 bg-primary-soft/50"
    >
      <header className="px-5 pt-4 pb-3">
        <h2 id="unfinished-title" className="text-sm font-semibold text-fg">
          {many ? "You have unfinished uploads" : "You have an unfinished upload"}
        </h2>
        <p className="mt-0.5 text-[13px] text-fg-muted">
          Choose {many ? "the same video for any of them" : "the same video"} below and the upload
          continues where it stopped, without re-sending what's already saved.
        </p>
      </header>
      <ul className="divide-y divide-primary/20 border-t border-primary/20">
        {uploads.map((upload) => (
          <UnfinishedRow key={upload.uploadId} upload={upload} onDiscard={onDiscard} />
        ))}
      </ul>
    </section>
  );
}

function UnfinishedRow({
  upload,
  onDiscard,
}: {
  upload: ResumableUpload;
  onDiscard: (uploadId: string) => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [failed, setFailed] = useState(false);
  const percent = Math.min(100, Math.floor((upload.savedBytes / upload.sizeBytes) * 100));

  async function discard() {
    setDiscarding(true);
    setFailed(false);
    try {
      await onDiscard(upload.uploadId);
    } catch {
      setFailed(true);
      setDiscarding(false);
    }
  }

  return (
    <li className="px-5 py-4">
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface text-primary-text">
          <FilmIcon className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-fg" title={upload.filename}>
            {upload.filename}
          </p>
          <p className="mt-0.5 text-[13px] text-fg-muted">
            {formatBytes(upload.savedBytes)} of {formatBytes(upload.sizeBytes)} saved · Started{" "}
            {startedAt.format(new Date(upload.createdAt))}
          </p>
          <ProgressBar
            className="mt-2.5"
            value={percent}
            label={`${percent}% of ${upload.filename} is saved`}
          />
        </div>
        {!confirming && (
          <Button variant="ghost" className="-mt-1 shrink-0" onClick={() => setConfirming(true)}>
            Discard
          </Button>
        )}
      </div>

      {confirming && (
        <div
          role="alertdialog"
          aria-label={`Discard ${upload.filename}`}
          className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className={`text-[13px] ${failed ? "text-danger" : "text-fg-muted"}`}>
            {failed
              ? "Couldn't discard it. Try again."
              : "Discarding deletes the saved part, so you'd start this video over."}
          </p>
          <div className="flex shrink-0 gap-2">
            <Button variant="secondary" disabled={discarding} onClick={() => setConfirming(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              loading={discarding}
              loadingText="Discarding…"
              onClick={() => void discard()}
            >
              Discard upload
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
