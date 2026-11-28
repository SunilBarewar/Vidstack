import { apiRequest } from "@/lib/api";

export type VideoStatus = "UPLOADING" | "UPLOADED" | "ABORTED";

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
  createdAt: string;
  updatedAt: string;
}

export interface VideoPage {
  videos: Video[];
  /** Pass to the next call to get the page after this one. `null` on the last page. */
  nextCursor: string | null;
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
