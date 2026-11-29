import { UnrecoverableError } from "bullmq";
import { describe, expect, it } from "vitest";
import { parseProbeOutput } from "@/lib/ffprobe";

const video = { codec_type: "video", width: 1920, height: 1080 };
const audio = { codec_type: "audio" };

describe("parseProbeOutput", () => {
  it("reads the size, duration and whether there is audio", () => {
    expect(parseProbeOutput({ streams: [video, audio], format: { duration: "12.5" } })).toEqual({
      width: 1920,
      height: 1080,
      durationSeconds: 12.5,
      hasAudio: true,
    });
  });

  it("reports a silent video as having no audio", () => {
    const info = parseProbeOutput({ streams: [video], format: { duration: "3" } });
    expect(info.hasAudio).toBe(false);
  });

  it("swaps the sides of a video stored sideways", () => {
    const byTag = { ...video, tags: { rotate: "90" } };
    const bySideData = { ...video, side_data_list: [{ rotation: -90 }] };
    for (const stream of [byTag, bySideData]) {
      const info = parseProbeOutput({ streams: [stream], format: { duration: "3" } });
      expect(info).toMatchObject({ width: 1080, height: 1920 });
    }
  });

  it("does not swap for a 180 degree rotation", () => {
    const stream = { ...video, side_data_list: [{ rotation: 180 }] };
    const info = parseProbeOutput({ streams: [stream], format: { duration: "3" } });
    expect(info).toMatchObject({ width: 1920, height: 1080 });
  });

  it("ignores cover art when looking for the video", () => {
    const cover = { ...video, disposition: { attached_pic: 1 } };
    expect(() => parseProbeOutput({ streams: [cover, audio], format: { duration: "3" } })).toThrow(
      UnrecoverableError,
    );
  });

  it("fails for good when there is no video stream", () => {
    expect(() => parseProbeOutput({ streams: [audio], format: { duration: "3" } })).toThrow(
      "no video stream",
    );
    expect(() => parseProbeOutput({})).toThrow(UnrecoverableError);
  });

  it("fails for good when the duration is missing or not positive", () => {
    expect(() => parseProbeOutput({ streams: [video], format: {} })).toThrow("no duration");
    expect(() => parseProbeOutput({ streams: [video], format: { duration: "0" } })).toThrow(
      UnrecoverableError,
    );
  });
});
