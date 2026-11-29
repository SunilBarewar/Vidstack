import type { VideoInfo } from "@/lib/ffprobe";

export interface Rendition {
  /** Output height in pixels. The width follows from the source's shape. */
  height: number;
  /** Cap on the video bitrate, in kilobits per second. */
  maxVideoKbps: number;
}

/**
 * How long each streaming segment is, in seconds. The encode places a keyframe at every multiple
 * of this, so each size can be cut into segments at the same moments. That is what lets a player
 * switch between sizes without a hiccup.
 */
export const SEGMENT_SECONDS = 6;

/** The audio bitrate, in kilobits per second. */
export const AUDIO_KBPS = 128;

/** The sizes we offer, largest first. */
const LADDER: Rendition[] = [
  { height: 1080, maxVideoKbps: 5000 },
  { height: 720, maxVideoKbps: 2800 },
  { height: 480, maxVideoKbps: 1400 },
  { height: 360, maxVideoKbps: 800 },
];

/**
 * Picks the renditions to make for a source of this height. Never upscales: a 1000p video gets
 * 720p, 480p and 360p. A source smaller than every rung gets one rendition at its own size.
 */
export function selectRenditions(sourceHeight: number): Rendition[] {
  const fits = LADDER.filter((rendition) => rendition.height <= sourceHeight);
  if (fits.length > 0) return fits;

  // H.264 needs even dimensions.
  const smallest = LADDER[LADDER.length - 1]!;
  return [{ ...smallest, height: Math.max(2, sourceHeight - (sourceHeight % 2)) }];
}

/** The ffmpeg arguments that make one rendition: H.264 video, AAC audio, playable while loading. */
export function buildFfmpegArgs(
  input: string,
  output: string,
  rendition: Rendition,
  info: Pick<VideoInfo, "hasAudio">,
): string[] {
  return [
    "-y",
    "-i",
    input,
    // The first video stream, and the first audio stream if there is one.
    "-map",
    "0:v:0",
    ...(info.hasAudio ? ["-map", "0:a:0"] : []),
    // `-2` keeps the picture's shape with an even width.
    "-vf",
    `scale=-2:${rendition.height}`,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "23",
    "-maxrate",
    `${rendition.maxVideoKbps}k`,
    "-bufsize",
    `${rendition.maxVideoKbps * 2}k`,
    // A keyframe every `SEGMENT_SECONDS`, and none added at scene changes, so the keyframes of
    // every size line up. Streaming segments can only start on a keyframe.
    "-force_key_frames",
    `expr:gte(t,n_forced*${SEGMENT_SECONDS})`,
    "-sc_threshold",
    "0",
    "-pix_fmt",
    "yuv420p",
    ...(info.hasAudio ? ["-c:a", "aac", "-b:a", `${AUDIO_KBPS}k`] : []),
    // Put the index at the start of the file so a player can begin before it has all of it.
    "-movflags",
    "+faststart",
    // Machine-readable progress on stdout.
    "-progress",
    "pipe:1",
    "-nostats",
    output,
  ];
}
