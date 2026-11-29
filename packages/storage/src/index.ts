/**
 * Where a video's files live in the bucket. The API and the worker both need these, so the layout
 * is defined once, here:
 *
 *   videos/{accountId}/{videoId}.{ext}               the uploaded original
 *   transcoded/{accountId}/{videoId}/mp4/{height}p.mp4   one file per MP4 rendition
 *   transcoded/{accountId}/{videoId}/hls/...         (later, if streaming is added)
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
