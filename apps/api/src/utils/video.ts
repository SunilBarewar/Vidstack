import type { VideoModel } from "@vidstack/database";

const MAX_FAILURE_REASON_LENGTH = 200;

/**
 * Why transcoding failed, for the person who owns the video. The worker stores the full error for
 * operators, and that can run to many lines of tool output, so only the first line is sent, and
 * only for a failed video.
 */
function publicFailureReason(video: VideoModel): string | null {
  if (video.status !== "FAILED" || !video.failureReason) return null;
  const firstLine = video.failureReason.split("\n")[0]?.trim() ?? "";
  return firstLine.slice(0, MAX_FAILURE_REASON_LENGTH) || null;
}

/** The video fields that are safe to send to clients, with `sizeBytes` as a JSON-safe number. */
export function toPublicVideo(video: VideoModel) {
  return {
    id: video.id,
    title: video.title,
    filename: video.filename,
    mimeType: video.mimeType,
    sizeBytes: Number(video.sizeBytes),
    status: video.status,
    visibility: video.visibility,
    uploadedAt: video.uploadedAt,
    failureReason: publicFailureReason(video),
    createdAt: video.createdAt,
    updatedAt: video.updatedAt,
  };
}
