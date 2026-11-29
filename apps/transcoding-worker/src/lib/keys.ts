/**
 * Where an MP4 rendition is stored. Each kind of output gets its own folder under the video
 * (`mp4/` now, `hls/` if streaming is added), so one video's files can be found, served or
 * deleted by prefix.
 *
 * Built only from ids and the height, so the key is the same on every attempt: a retried job
 * overwrites its earlier upload instead of piling up files.
 */
export function buildRenditionKey(accountId: string, videoId: string, height: number): string {
  return `transcoded/${accountId}/${videoId}/mp4/${height}p.mp4`;
}
