import type { VideoStatus } from "@/features/videos/api/videos";

interface StatusInfo {
  /** The word on the badge. */
  label: string;
  /** Classes for the badge's colours. Always paired with the label, never colour alone. */
  badge: string;
}

/**
 * How each status looks. New statuses (such as processing steps) get one line here and show up
 * everywhere videos are listed.
 *
 * "Unfinished" is deliberately not "Uploading": the record stays in this state when someone
 * closes the tab, and nothing is being sent any more.
 */
export const videoStatus: Record<VideoStatus, StatusInfo> = {
  UPLOADING: { label: "Unfinished", badge: "bg-primary-soft text-primary-text" },
  UPLOADED: { label: "Uploaded", badge: "bg-success-soft text-success" },
  ABORTED: { label: "Cancelled", badge: "bg-surface-muted text-fg-muted" },
};
