/**
 * Where a video's files live in the bucket. The API and the worker both need these, so the layout
 * is defined once, here:
 *
 *   videos/{accountId}/{videoId}.{ext}               the uploaded original
 *   transcoded/{accountId}/{videoId}/mp4/{height}p.mp4   one file per MP4 rendition
 *   transcoded/{accountId}/{videoId}/hls/master.m3u8              the streaming playlist of sizes
 *   transcoded/{accountId}/{videoId}/hls/{height}p/index.m3u8     one size's playlist
 *   transcoded/{accountId}/{videoId}/hls/{height}p/segment_00000.ts   its pieces, 6 seconds each
 *
 * Keys are built only from ids we generate, never from a filename.
 */

/** Everything the transcoder made for one video. Delete this prefix to remove all of it. */
export function renditionsPrefix(accountId: string, videoId: string): string {
  return `transcoded/${accountId}/${videoId}/`;
}

/**
 * Where an MP4 rendition is stored. Built only from ids and the height, so the key is the same on
 * every attempt: a retried job overwrites its earlier upload instead of piling up files.
 */
export function buildRenditionKey(accountId: string, videoId: string, height: number): string {
  return `${renditionsPrefix(accountId, videoId)}mp4/${height}p.mp4`;
}

/** The master playlist's file name, and where it sits in the `hls/` folder. */
export const HLS_MASTER_FILENAME = "master.m3u8";

/** The file name of one size's playlist, inside that size's folder. */
export const HLS_PLAYLIST_FILENAME = "index.m3u8";

/** The folder name for one size's playlist and pieces, relative to the `hls/` folder. */
export function hlsVariantFolder(height: number): string {
  return `${height}p`;
}

/** Everything streaming needs for one video. */
export function hlsPrefix(accountId: string, videoId: string): string {
  return `${renditionsPrefix(accountId, videoId)}hls/`;
}

/** Where the master playlist is, the one a player opens first. */
export function buildHlsMasterKey(accountId: string, videoId: string): string {
  return `${hlsPrefix(accountId, videoId)}${HLS_MASTER_FILENAME}`;
}

/** The folder holding one size's playlist and pieces. Ends in a slash. */
export function buildHlsVariantPrefix(accountId: string, videoId: string, height: number): string {
  return `${hlsPrefix(accountId, videoId)}${hlsVariantFolder(height)}/`;
}

/** Where one size's playlist is. */
export function buildHlsPlaylistKey(accountId: string, videoId: string, height: number): string {
  return `${buildHlsVariantPrefix(accountId, videoId, height)}${HLS_PLAYLIST_FILENAME}`;
}
