import { describe, expect, it } from "vitest";
import { buildFfmpegArgs, selectRenditions } from "@/lib/renditions";

const heights = (sourceHeight: number) => selectRenditions(sourceHeight).map((r) => r.height);

describe("selectRenditions", () => {
  it("makes the whole ladder for a 1080p or larger source", () => {
    expect(heights(1080)).toEqual([1080, 720, 480, 360]);
    expect(heights(2160)).toEqual([1080, 720, 480, 360]);
  });

  it("never upscales", () => {
    expect(heights(1000)).toEqual([720, 480, 360]);
    expect(heights(720)).toEqual([720, 480, 360]);
    expect(heights(400)).toEqual([360]);
  });

  it("keeps a source smaller than every rung at its own size, rounded down to even", () => {
    expect(heights(240)).toEqual([240]);
    expect(heights(241)).toEqual([240]);
    expect(heights(1)).toEqual([2]);
  });
});

describe("buildFfmpegArgs", () => {
  const rendition = { height: 720, maxVideoKbps: 2800 };

  it("scales to the height with an even width and caps the bitrate", () => {
    const args = buildFfmpegArgs("in.mp4", "out.mp4", rendition, { hasAudio: true });
    expect(args).toContain("scale=-2:720");
    expect(args[args.indexOf("-maxrate") + 1]).toBe("2800k");
    expect(args[args.indexOf("-bufsize") + 1]).toBe("5600k");
    expect(args.at(-1)).toBe("out.mp4");
    expect(args[args.indexOf("-i") + 1]).toBe("in.mp4");
  });

  it("puts a keyframe every 6 seconds and none at scene changes, so every size can be cut alike", () => {
    const args = buildFfmpegArgs("in.mp4", "out.mp4", rendition, { hasAudio: true });
    expect(args[args.indexOf("-force_key_frames") + 1]).toBe("expr:gte(t,n_forced*6)");
    expect(args[args.indexOf("-sc_threshold") + 1]).toBe("0");
  });

  it("encodes audio when the source has some", () => {
    const args = buildFfmpegArgs("in.mp4", "out.mp4", rendition, { hasAudio: true });
    expect(args).toContain("0:a:0");
    expect(args).toContain("aac");
  });

  it("leaves out the audio options for a silent source, which would otherwise fail", () => {
    const args = buildFfmpegArgs("in.mp4", "out.mp4", rendition, { hasAudio: false });
    expect(args).not.toContain("0:a:0");
    expect(args).not.toContain("aac");
  });
});
