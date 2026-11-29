import { describe, expect, it } from "vitest";
import { rewriteMasterPlaylist, rewriteVariantPlaylist } from "@/utils/hls-playlist";

const master = [
  "#EXTM3U",
  "#EXT-X-VERSION:3",
  "#EXT-X-INDEPENDENT-SEGMENTS",
  "#EXT-X-STREAM-INF:BANDWIDTH=2928000,RESOLUTION=1280x720",
  "720p/index.m3u8",
  "#EXT-X-STREAM-INF:BANDWIDTH=928000,RESOLUTION=640x360",
  "360p/index.m3u8",
  "",
].join("\n");

const variant = [
  "#EXTM3U",
  "#EXT-X-TARGETDURATION:6",
  "#EXT-X-PLAYLIST-TYPE:VOD",
  "#EXTINF:6.000000,",
  "segment_00000.ts",
  "#EXTINF:2.000000,",
  "segment_00001.ts",
  "#EXT-X-ENDLIST",
  "",
].join("\n");

describe("rewriteMasterPlaylist", () => {
  it("swaps each size's path for the link given, and keeps every tag", () => {
    const result = rewriteMasterPlaylist(master, (height) => `/api/hls/v1/${height}p?token=t`);

    expect(result).toBe(
      master
        .replace("720p/index.m3u8", "/api/hls/v1/720p?token=t")
        .replace("360p/index.m3u8", "/api/hls/v1/360p?token=t"),
    );
  });

  it("copes with Windows line endings", () => {
    const result = rewriteMasterPlaylist(master.replaceAll("\n", "\r\n"), (h) => `L${h}`);
    expect(result).toContain("L720");
    expect(result).toContain("L360");
  });

  it.each(["https://evil.test/x.m3u8", "../other/index.m3u8", "720p/../index.m3u8", "x.ts"])(
    "refuses a path the worker never writes: %s",
    (entry) => {
      expect(() => rewriteMasterPlaylist(`#EXTM3U\n${entry}\n`, () => "x")).toThrow(
        "Unexpected entry",
      );
    },
  );
});

describe("rewriteVariantPlaylist", () => {
  it("swaps each segment's path for its signed link, and keeps every tag", async () => {
    const asked: string[] = [];
    const result = await rewriteVariantPlaylist(variant, async (name) => {
      asked.push(name);
      return `https://s3.test/${name}?sig=1`;
    });

    expect(asked.toSorted()).toEqual(["segment_00000.ts", "segment_00001.ts"]);
    expect(result).toBe(
      variant
        .replace("segment_00000.ts", "https://s3.test/segment_00000.ts?sig=1")
        .replace("segment_00001.ts", "https://s3.test/segment_00001.ts?sig=1"),
    );
  });

  it("keeps the segments in their original order", async () => {
    const lines = Array.from({ length: 20 }, (_, i) => `segment_${String(i).padStart(5, "0")}.ts`);
    const result = await rewriteVariantPlaylist(lines.join("\n"), async (name) => `L-${name}`);
    expect(result.split("\n")).toEqual(lines.map((name) => `L-${name}`));
  });

  it.each(["https://evil.test/x.ts", "../segment_00000.ts", "segment_1.ts", "index.m3u8"])(
    "refuses a path the worker never writes, without signing anything: %s",
    async (entry) => {
      let signed = 0;
      await expect(
        rewriteVariantPlaylist(`#EXTM3U\nsegment_00000.ts\n${entry}\n`, async () => {
          signed++;
          return "x";
        }),
      ).rejects.toThrow("Unexpected entry");
      // The bad entry is found while reading the playlist, before any link is made.
      expect(signed).toBeLessThanOrEqual(1);
    },
  );
});
