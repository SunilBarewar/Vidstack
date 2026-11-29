import { apiRequest } from "@/lib/api";

/**
 * Where a video is: an upload in progress, waiting to be transcoded (UPLOADED), being
 * transcoded, finished, failed, or cancelled.
 */
export type VideoStatus = "UPLOADING" | "UPLOADED" | "PROCESSING" | "READY" | "FAILED" | "ABORTED";

/** A video as the API describes it. */
export interface Video {
  id: string;
  /** The filename without its extension. */
  title: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  status: VideoStatus;
  uploadedAt: string | null;
  /** Why transcoding failed. Only set when the status is FAILED. */
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VideoPage {
  videos: Video[];
  /** Pass to the next call to get the page after this one. `null` on the last page. */
  nextCursor: string | null;
}

/** Deletes the video, its converted versions and all its files for good. */
export function deleteVideo(id: string, signal?: AbortSignal) {
  return apiRequest<{ id: string }>(`/videos/${encodeURIComponent(id)}`, {
    method: "DELETE",
    signal,
  });
}

/** One page of the account's videos, newest first. */
export function listVideos(
  { cursor, limit }: { cursor?: string | null; limit?: number } = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (limit !== undefined) params.set("limit", String(limit));
  if (cursor) params.set("cursor", cursor);
  const query = params.size > 0 ? `?${params}` : "";
  return apiRequest<VideoPage>(`/videos${query}`, { signal });
}
