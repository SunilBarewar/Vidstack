import { stat } from "node:fs/promises";
import path from "node:path";
import { runFfmpeg } from "@/lib/ffmpeg";
import { probeVideo, type VideoInfo } from "@/lib/ffprobe";
import { buildFfmpegArgs, selectRenditions } from "@/lib/renditions";

export interface TranscodedRendition {
  height: number;
  /** The width the output really has, which follows from the source's shape. */
  width: number;
  /** The cap on its video bitrate, in kilobits per second. */
  maxVideoKbps: number;
  filePath: string;
  sizeBytes: number;
}

export interface TranscodeResult {
  source: VideoInfo;
  renditions: TranscodedRendition[];
}

export interface TranscodeOptions {
  /** Called with overall progress as a whole percent, from 0 to 100. */
  onProgress?: (percent: number) => void;
  /** Aborting stops the transcode that is running. */
  signal?: AbortSignal;
}

/** Transcodes the downloaded source into each rendition, one after the other, inside `workDir`. */
export async function transcodeVideo(
  sourcePath: string,
  workDir: string,
  { onProgress, signal }: TranscodeOptions = {},
): Promise<TranscodeResult> {
  const source = await probeVideo(sourcePath);
  const plan = selectRenditions(source.height);

  const renditions: TranscodedRendition[] = [];
  let lastPercent = -1;
  // One at a time on purpose: ffmpeg already uses every core, so running them together would
  // only compete for the CPU and the disk.
  for (const [index, rendition] of plan.entries()) {
    const filePath = path.join(workDir, `${rendition.height}p.mp4`);

    await runFfmpeg(buildFfmpegArgs(sourcePath, filePath, rendition, source), {
      durationSeconds: source.durationSeconds,
      signal,
      onProgress: (fraction) => {
        // Report each whole percent once, not every line ffmpeg prints.
        const percent = Math.floor(((index + fraction) / plan.length) * 100);
        if (percent !== lastPercent) {
          lastPercent = percent;
          onProgress?.(percent);
        }
      },
    });

    const output = await probeVideo(filePath);
    renditions.push({
      height: output.height,
      width: output.width,
      maxVideoKbps: rendition.maxVideoKbps,
      filePath,
      sizeBytes: (await stat(filePath)).size,
    });
  }

  return { source, renditions };
}
