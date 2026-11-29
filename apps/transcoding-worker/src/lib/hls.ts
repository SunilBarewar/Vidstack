import { SEGMENT_SECONDS } from "@/lib/renditions";

/**
 * The ffmpeg arguments that cut a finished MP4 into streaming segments, without encoding it again.
 * It writes `index.m3u8` and the numbered `.ts` segments it lists into `outputDir`.
 */
export function buildHlsPackageArgs(input: string, outputDir: string): string[] {
  return [
    "-y",
    "-i",
    input,
    // Copy the streams as they are: the MP4 is already the right size and codec.
    "-c",
    "copy",
    "-f",
    "hls",
    "-hls_time",
    String(SEGMENT_SECONDS),
    // A complete playlist that lists every segment, not a rolling live one.
    "-hls_playlist_type",
    "vod",
    // Each segment can be decoded on its own, so a player can start or switch at any of them.
    "-hls_flags",
    "independent_segments",
    "-hls_segment_filename",
    `${outputDir}/segment_%05d.ts`,
    `${outputDir}/index.m3u8`,
  ];
}

/** One size, as the master playlist describes it. */
export interface HlsVariant {
  height: number;
  width: number;
  /** The most bits per second the player needs to keep up with this size. */
  bandwidth: number;
  /** Where its playlist is, relative to the master playlist. */
  uri: string;
}

/** The master playlist: the list of sizes a player picks from, largest first. */
export function buildMasterPlaylist(variants: HlsVariant[]): string {
  const sorted = [...variants].sort((a, b) => b.height - a.height);
  const lines = ["#EXTM3U", "#EXT-X-VERSION:3", "#EXT-X-INDEPENDENT-SEGMENTS"];
  for (const variant of sorted) {
    lines.push(
      `#EXT-X-STREAM-INF:BANDWIDTH=${variant.bandwidth},RESOLUTION=${variant.width}x${variant.height}`,
      variant.uri,
    );
  }
  return `${lines.join("\n")}\n`;
}
