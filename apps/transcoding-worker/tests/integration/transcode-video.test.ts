import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { UnrecoverableError } from "bullmq";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { probeVideo } from "@/lib/ffprobe";
import { transcodeVideo } from "@/steps/transcode-video";

// These run the real ffmpeg on a tiny generated clip, so they are skipped where it isn't installed.
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "transcode-test-"));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** Makes a short test clip with a picture and (optionally) a tone. */
function makeClip(name: string, size: string, withAudio: boolean): string {
  const file = path.join(dir, name);
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `testsrc=size=${size}:rate=15:duration=2`,
      ...(withAudio ? ["-f", "lavfi", "-i", "sine=frequency=440:duration=2"] : []),
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      ...(withAudio ? ["-c:a", "aac"] : []),
      file,
    ],
    { stdio: "ignore" },
  );
  return file;
}

describe.skipIf(!hasFfmpeg)("transcodeVideo (real ffmpeg)", () => {
  it("makes a rendition for every ladder height up to the source, never larger", async () => {
    const source = makeClip("hd.mp4", "1280x720", true);
    const percents: number[] = [];

    const { source: info, renditions } = await transcodeVideo(source, dir, {
      onProgress: (percent) => percents.push(percent),
    });

    expect(info).toMatchObject({ width: 1280, height: 720, hasAudio: true });
    expect(renditions.map((r) => r.height)).toEqual([720, 480, 360]);
    expect(renditions.map((r) => r.width)).toEqual([1280, 854, 640]);
    for (const rendition of renditions) {
      expect(rendition.sizeBytes).toBeGreaterThan(0);
      const output = await probeVideo(rendition.filePath);
      expect(output).toMatchObject({ height: rendition.height, hasAudio: true });
      expect(output.durationSeconds).toBeCloseTo(2, 0);
    }

    // Progress only moves forward and ends at 100.
    expect(percents.at(-1)).toBe(100);
    expect(percents).toEqual(percents.toSorted((a, b) => a - b));
  });

  it("handles a clip without audio", async () => {
    const source = makeClip("silent.mp4", "640x360", false);
    const { renditions } = await transcodeVideo(source, dir);
    expect(renditions.map((r) => r.height)).toEqual([360]);
    expect(await probeVideo(renditions[0]!.filePath)).toMatchObject({ hasAudio: false });
  });

  it("fails for good, without retrying, when the file is not a video", async () => {
    const notVideo = path.join(dir, "notes.mp4");
    await writeFile(notVideo, "not a video");
    await expect(transcodeVideo(notVideo, dir)).rejects.toBeInstanceOf(UnrecoverableError);
  });
});
