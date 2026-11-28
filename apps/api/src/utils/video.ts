import type { VideoModel } from "@vidstack/database";

/** The video fields that are safe to send to clients, with `sizeBytes` as a JSON-safe number. */
export function toPublicVideo(video: VideoModel) {
  return {
    id: video.id,
    title: video.title,
    filename: video.filename,
    mimeType: video.mimeType,
    sizeBytes: Number(video.sizeBytes),
    status: video.status,
    uploadedAt: video.uploadedAt,
    createdAt: video.createdAt,
    updatedAt: video.updatedAt,
  };
}
