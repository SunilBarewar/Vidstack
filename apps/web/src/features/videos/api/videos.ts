import { apiRequest } from "@/lib/api";

/**
 * Where a video is: an upload in progress, waiting to be transcoded (UPLOADED), being
 * transcoded, finished, failed, or cancelled.
 */
export type VideoStatus = "UPLOADING" | "UPLOADED" | "PROCESSING" | "READY" | "FAILED" | "ABORTED";

/** Who can watch a video: only its owner, or anyone through the embed player. */
export type VideoVisibility = "PRIVATE" | "PUBLIC";

/** A video as the API describes it. */
export interface Video {
  id: string;
  /** The filename without its extension. */
  title: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  status: VideoStatus;
  visibility: VideoVisibility;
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

/** One converted version of a video, with a temporary link to stream it from. */
export interface PlaybackSource {
  height: number;
  width: number;
  type: string;
  url: string;
}

export interface Playback {
  title: string;
  durationSeconds: number;
  /** Largest first. */
  sources: PlaybackSource[];
  /** How long the links work, in seconds. */
  expiresIn: number;
}

/** Where to stream a ready video from. The links are temporary, so ask again rather than saving them. */
export function getPlayback(id: string, signal?: AbortSignal) {
  return apiRequest<Playback>(`/videos/${encodeURIComponent(id)}/playback`, { signal });
}

/** Makes a video public (watchable through the embed player) or private again. */
export function setVideoVisibility(id: string, visibility: VideoVisibility, signal?: AbortSignal) {
  return apiRequest<Video>(`/videos/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: { visibility },
    signal,
  });
}

/**
 * Where the embed player streams a public video from. `parent` is the website the player is
 * shown on, or `undefined` when the player is opened on its own.
 */
export function getEmbedPlayback(id: string, parent: string | undefined, signal?: AbortSignal) {
  const query = parent === undefined ? "" : `?parent=${encodeURIComponent(parent)}`;
  return apiRequest<Playback>(`/embed/${encodeURIComponent(id)}/playback${query}`, { signal });
}
