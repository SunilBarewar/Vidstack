import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { packageHls } from "@/steps/package-hls";
import { transcodeVideo } from "@/steps/transcode-video";

// These run the real ffmpeg on a tiny generated clip, so they are skipped where it isn't installed.
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "package-hls-test-"));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** Makes a clip with a picture and a tone. */
function makeClip(name: string, size: string, seconds: number): string {
  const file = path.join(dir, name);
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `testsrc=size=${size}:rate=15:duration=${seconds}`,
      "-f",
      "lavfi",
      "-i",
      `sine=frequency=440:duration=${seconds}`,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      file,
    ],
    { stdio: "ignore" },
  );
  return file;
}

describe.skipIf(!hasFfmpeg)("packageHls (real ffmpeg)", () => {
  it("cuts every size into 6-second segments and lists them in a master playlist", async () => {
    // 14 seconds: two full segments and a 2-second one at the end.
    const source = makeClip("hd.mp4", "1280x720", 14);
    const work = path.join(dir, "job-1");
    await mkdir(work);
    const { source: info, renditions } = await transcodeVideo(source, work);

    const hls = await packageHls(renditions, work, info.durationSeconds);

    expect(hls.variants.map((v) => v.height)).toEqual([720, 480, 360]);
    for (const variant of hls.variants) {
      const files = (await readdir(variant.dir)).toSorted();
      expect(files).toEqual([
        "index.m3u8",
        "segment_00000.ts",
        "segment_00001.ts",
        "segment_00002.ts",
      ]);
      const playlist = await readFile(path.join(variant.dir, "index.m3u8"), "utf8");
      expect(playlist).toContain("#EXT-X-PLAYLIST-TYPE:VOD");
      expect(playlist).toContain("#EXT-X-ENDLIST");
      expect([...playlist.matchAll(/#EXTINF:([\d.]+)/g)].map((m) => Number(m[1]))).toEqual([
        6, 6, 2,
      ]);
    }

    const master = await readFile(hls.masterPath, "utf8");
    expect(master).toContain(
      "#EXT-X-STREAM-INF:BANDWIDTH=2928000,RESOLUTION=1280x720\n720p/index.m3u8",
    );
    expect(master).toContain("RESOLUTION=854x480\n480p/index.m3u8");
    expect(master).toContain("RESOLUTION=640x360\n360p/index.m3u8");
    // Largest first.
    expect(master.indexOf("720p/index.m3u8")).toBeLessThan(master.indexOf("360p/index.m3u8"));
  });

  it("puts everything inside an hls folder in the work directory", async () => {
    const source = makeClip("small.mp4", "640x360", 3);
    const work = path.join(dir, "job-2");
    await mkdir(work);
    const { source: info, renditions } = await transcodeVideo(source, work);

    const hls = await packageHls(renditions, work, info.durationSeconds);

    expect(hls.dir).toBe(path.join(work, "hls"));
    expect((await readdir(hls.dir)).toSorted()).toEqual(["360p", "master.m3u8"]);
  });

  it("stops and rejects with the abort reason when the signal is already aborted", async () => {
    const source = makeClip("abort.mp4", "640x360", 3);
    const work = path.join(dir, "job-3");
    await mkdir(work);
    const { source: info, renditions } = await transcodeVideo(source, work);
    const reason = new Error("the worker is shutting down");

    await expect(
      packageHls(renditions, work, info.durationSeconds, AbortSignal.abort(reason)),
    ).rejects.toBe(reason);
  });
});
