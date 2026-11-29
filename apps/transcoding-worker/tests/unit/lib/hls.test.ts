import { describe, expect, it } from "vitest";
import { buildHlsPackageArgs, buildMasterPlaylist } from "@/lib/hls";

describe("buildHlsPackageArgs", () => {
  const args = buildHlsPackageArgs("in.mp4", "out/720p");

  it("copies the streams instead of encoding them again", () => {
    expect(args[args.indexOf("-c") + 1]).toBe("copy");
  });

  it("writes a complete playlist and numbered segments into the folder", () => {
    expect(args[args.indexOf("-hls_playlist_type") + 1]).toBe("vod");
    expect(args[args.indexOf("-hls_segment_filename") + 1]).toBe("out/720p/segment_%05d.ts");
    expect(args.at(-1)).toBe("out/720p/index.m3u8");
    expect(args[args.indexOf("-i") + 1]).toBe("in.mp4");
  });

  it("cuts a segment every 6 seconds", () => {
    expect(args[args.indexOf("-hls_time") + 1]).toBe("6");
  });
});

describe("buildMasterPlaylist", () => {
  it("lists each size with its bandwidth and resolution, largest first", () => {
    const playlist = buildMasterPlaylist([
      { height: 480, width: 854, bandwidth: 1_500_000, uri: "480p/index.m3u8" },
      { height: 1080, width: 1920, bandwidth: 5_200_000, uri: "1080p/index.m3u8" },
    ]);

    expect(playlist).toBe(
      [
        "#EXTM3U",
        "#EXT-X-VERSION:3",
        "#EXT-X-INDEPENDENT-SEGMENTS",
        "#EXT-X-STREAM-INF:BANDWIDTH=5200000,RESOLUTION=1920x1080",
        "1080p/index.m3u8",
        "#EXT-X-STREAM-INF:BANDWIDTH=1500000,RESOLUTION=854x480",
        "480p/index.m3u8",
        "",
      ].join("\n"),
    );
  });

  it("doesn't change the list it was given", () => {
    const variants = [
      { height: 360, width: 640, bandwidth: 1, uri: "a" },
      { height: 720, width: 1280, bandwidth: 2, uri: "b" },
    ];
    buildMasterPlaylist(variants);
    expect(variants.map((v) => v.height)).toEqual([360, 720]);
  });
});
