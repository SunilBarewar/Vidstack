import type { VideoStatus } from "@/features/videos/api/videos";

interface StatusInfo {
  /** The word on the badge. */
  label: string;
  /** Classes for the badge's colours. Always paired with the label, never colour alone. */
  badge: string;
}

/**
 * How each status looks. A new status gets one line here and shows up everywhere
 * videos are listed.
 *
 * "Unfinished" is deliberately not "Uploading": the record stays in this state when someone
 * closes the tab, and nothing is being sent any more.
 */
export const videoStatus: Record<VideoStatus, StatusInfo> = {
  UPLOADING: { label: "Unfinished", badge: "bg-primary-soft text-primary-text" },
  // Uploaded and waiting for a worker to pick it up.
  UPLOADED: { label: "Queued", badge: "bg-surface-muted text-fg" },
  // Pulses to show work is going on, unless the person prefers reduced motion.
  PROCESSING: {
    label: "Processing",
    badge: "bg-primary-soft text-primary-text motion-safe:animate-pulse",
  },
  READY: { label: "Ready", badge: "bg-success-soft text-success" },
  FAILED: { label: "Failed", badge: "bg-danger-soft text-danger" },
  ABORTED: { label: "Cancelled", badge: "bg-surface-muted text-fg-muted" },
};

/**
 * Whether a video can be deleted from the list. Not while it is being transcoded (the worker is
 * still writing its files), and an unfinished upload is cancelled or continued instead.
 */
export function canDeleteVideo(status: VideoStatus): boolean {
  return status === "UPLOADED" || status === "READY" || status === "FAILED";
}
