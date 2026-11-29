import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { UnrecoverableError } from "bullmq";
import { z } from "zod";

const execFileAsync = promisify(execFile);

export interface VideoInfo {
  /** Picture size as people see it, after any rotation flag is applied. */
  width: number;
  height: number;
  durationSeconds: number;
  hasAudio: boolean;
}

const probeSchema = z.object({
  streams: z
    .array(
      z.object({
        codec_type: z.string().optional(),
        width: z.number().optional(),
        height: z.number().optional(),
        disposition: z.object({ attached_pic: z.number().optional() }).optional(),
        tags: z.object({ rotate: z.string().optional() }).optional(),
        side_data_list: z.array(z.object({ rotation: z.number().optional() })).optional(),
      }),
    )
    .default([]),
  format: z.object({ duration: z.string().optional() }).default({}),
});

/** Turns ffprobe's JSON into the facts the transcoder needs. Throws if it isn't a usable video. */
export function parseProbeOutput(json: unknown): VideoInfo {
  const { streams, format } = probeSchema.parse(json);

  // Cover art in an audio file shows up as a video stream; it is not the video.
  const video = streams.find(
    (stream) => stream.codec_type === "video" && !stream.disposition?.attached_pic,
  );
  if (!video?.width || !video.height) {
    throw new UnrecoverableError("the file has no video stream");
  }

  const durationSeconds = Number(format.duration);
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new UnrecoverableError("the video has no duration");
  }

  // Phone videos are often stored sideways with a rotation flag, which ffmpeg applies when it
  // transcodes. Swap the sides so the sizes match what the output will be.
  const rotation = Math.abs(
    video.side_data_list?.find((data) => data.rotation !== undefined)?.rotation ??
      Number(video.tags?.rotate ?? 0),
  );
  const sideways = rotation % 180 === 90;

  return {
    width: sideways ? video.height : video.width,
    height: sideways ? video.width : video.height,
    durationSeconds,
    hasAudio: streams.some((stream) => stream.codec_type === "audio"),
  };
}

/** Reads a video file's size, duration and streams with ffprobe. */
export async function probeVideo(filePath: string): Promise<VideoInfo> {
  let stdout: string;
  try {
    ({ stdout } = await execFileAsync(
      "ffprobe",
      ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", filePath],
      { maxBuffer: 10 * 1024 * 1024 },
    ));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error("ffprobe is not installed or not on the PATH", { cause: error });
    }
    // ffprobe ran but couldn't read the file. Running it again won't change that.
    throw Object.assign(
      new UnrecoverableError(`ffprobe could not read the file: ${(error as Error).message}`),
      { cause: error },
    );
  }

  try {
    return parseProbeOutput(JSON.parse(stdout));
  } catch (error) {
    if (error instanceof UnrecoverableError) throw error;
    throw Object.assign(
      new UnrecoverableError(`ffprobe returned output we can't read: ${String(error)}`),
      { cause: error },
    );
  }
}
