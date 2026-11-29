/**
 * Playlists are stored in S3 with relative paths: the master playlist lists "720p/index.m3u8" and
 * each size's playlist lists "segment_00000.ts". These turn those paths into links a player can
 * fetch. Only the exact paths the worker writes are accepted, so a playlist can never make us
 * sign or serve some other file.
 */
const VARIANT_URI = /^(\d+)p\/index\.m3u8$/;
const SEGMENT_URI = /^segment_\d{5}\.ts$/;

/** The lines of a playlist, whatever line endings it uses. */
const splitLines = (text: string) => text.split(/\r?\n/);

/** A line that names a file, rather than a tag (`#EXT…`), a comment or a blank line. */
const isUri = (line: string) => line.trim() !== "" && !line.startsWith("#");

/**
 * Replaces each size's path in the master playlist with `variantUrl(height)`, such as a link to
 * our own playlist route. Throws if the playlist lists anything but the paths the worker writes.
 */
export function rewriteMasterPlaylist(
  text: string,
  variantUrl: (height: number) => string,
): string {
  return splitLines(text)
    .map((line) => {
      if (!isUri(line)) return line;
      const match = VARIANT_URI.exec(line.trim());
      if (!match) throw new Error(`Unexpected entry in the master playlist: ${line}`);
      return variantUrl(Number(match[1]));
    })
    .join("\n");
}

/**
 * Replaces each segment's path in one size's playlist with `segmentUrl(name)`, such as a
 * temporary link straight to S3. Throws if the playlist lists anything but the paths the worker
 * writes.
 */
export async function rewriteVariantPlaylist(
  text: string,
  segmentUrl: (name: string) => Promise<string>,
): Promise<string> {
  const lines = splitLines(text);
  const links = await Promise.all(
    lines.map((line) => {
      if (!isUri(line)) return line;
      const name = line.trim();
      if (!SEGMENT_URI.test(name)) {
        throw new Error(`Unexpected entry in the playlist: ${line}`);
      }
      return segmentUrl(name);
    }),
  );
  return links.join("\n");
}
