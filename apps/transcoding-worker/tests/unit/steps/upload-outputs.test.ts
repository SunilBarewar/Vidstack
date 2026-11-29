import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { s3 } from "@/lib/s3";
import type { PackagedHls } from "@/steps/package-hls";
import { uploadOutputs } from "@/steps/upload-outputs";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "upload-outputs-test-"));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

const video = { id: "vid-1", accountId: "acc-1" };

/** A packaged video with a folder per height, each holding a playlist and `segments` segments. */
async function packaged(heights: number[], segments = 2): Promise<PackagedHls> {
  const hlsDir = path.join(dir, "hls");
  const variants = [];
  for (const height of heights) {
    const variantDir = path.join(hlsDir, `${height}p`);
    await mkdir(variantDir, { recursive: true });
    await writeFile(path.join(variantDir, "index.m3u8"), "#EXTM3U");
    for (let i = 0; i < segments; i++) {
      await writeFile(path.join(variantDir, `segment_${String(i).padStart(5, "0")}.ts`), "12345");
    }
    variants.push({ height, width: height * 2, dir: variantDir });
  }
  const masterPath = path.join(hlsDir, "master.m3u8");
  await writeFile(masterPath, "#EXTM3U master");
  return { dir: hlsDir, masterPath, variants };
}

/** `send` is overloaded per command, so the stub can't match its type exactly. */
function stubS3() {
  return vi.spyOn(s3, "send").mockImplementation((async () => ({})) as typeof s3.send);
}

function uploads(send: ReturnType<typeof stubS3>) {
  return send.mock.calls.map(([command]) => {
    expect(command).toBeInstanceOf(PutObjectCommand);
    const { Key, ContentType } = (command as PutObjectCommand).input;
    return { key: Key, type: ContentType };
  });
}

describe("uploadOutputs", () => {
  it("uploads every file under the video's hls folder with the right content type", async () => {
    const send = stubS3();

    await uploadOutputs(video, await packaged([720, 360]));

    const sent = uploads(send);
    expect(sent).toHaveLength(2 * 3 + 1);
    expect(sent).toContainEqual({
      key: "transcoded/acc-1/vid-1/hls/720p/segment_00001.ts",
      type: "video/mp2t",
    });
    expect(sent).toContainEqual({
      key: "transcoded/acc-1/vid-1/hls/360p/index.m3u8",
      type: "application/vnd.apple.mpegurl",
    });
    expect(sent).toContainEqual({
      key: "transcoded/acc-1/vid-1/hls/master.m3u8",
      type: "application/vnd.apple.mpegurl",
    });
  });

  it("uploads the segments first, then the playlists, then the master playlist last", async () => {
    const send = stubS3();

    await uploadOutputs(video, await packaged([720, 360], 8));

    const types = uploads(send).map((u) => u.key!.split("/").pop());
    const lastSegment = types.findLastIndex((name) => name!.endsWith(".ts"));
    const firstPlaylist = types.findIndex((name) => name === "index.m3u8");
    expect(lastSegment).toBeLessThan(firstPlaylist);
    expect(types.at(-1)).toBe("master.m3u8");
    expect(types.indexOf("master.m3u8")).toBe(types.length - 1);
  });

  it("returns where each size's playlist is, and the total size of its files", async () => {
    stubS3();

    const result = await uploadOutputs(video, await packaged([720, 360]));

    expect(result.masterKey).toBe("transcoded/acc-1/vid-1/hls/master.m3u8");
    expect(result.variants).toEqual([
      {
        height: 720,
        width: 1440,
        playlistKey: "transcoded/acc-1/vid-1/hls/720p/index.m3u8",
        // A 7-byte playlist and two 5-byte segments.
        sizeBytes: 17,
      },
      {
        height: 360,
        width: 720,
        playlistKey: "transcoded/acc-1/vid-1/hls/360p/index.m3u8",
        sizeBytes: 17,
      },
    ]);
  });

  it("uploads several files at once, but never more than 6", async () => {
    let running = 0;
    let peak = 0;
    vi.spyOn(s3, "send").mockImplementation((async () => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 10));
      running--;
      return {};
    }) as typeof s3.send);

    await uploadOutputs(video, await packaged([720], 30));

    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(6);
  });

  it("reports the error and doesn't upload the playlists when a segment fails", async () => {
    const send = vi.spyOn(s3, "send").mockRejectedValue(new Error("access denied"));

    await expect(uploadOutputs(video, await packaged([720], 20))).rejects.toThrow("access denied");

    // Stopped early: not all 20 segments were tried, and no playlist went up.
    const keys = send.mock.calls.map(([command]) => (command as PutObjectCommand).input.Key);
    expect(keys.length).toBeLessThan(20);
    expect(keys.some((key) => key?.endsWith(".m3u8"))).toBe(false);
  });
});
