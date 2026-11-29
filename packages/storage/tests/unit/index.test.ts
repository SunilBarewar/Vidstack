import { describe, expect, it } from "vitest";
import {
  buildHlsMasterKey,
  buildHlsPlaylistKey,
  buildHlsVariantPrefix,
  buildRenditionKey,
  hlsPrefix,
  hlsVariantFolder,
  renditionsPrefix,
} from "../../src/index.js";

describe("renditionsPrefix", () => {
  it("is one folder per video, ending in a slash so it can't match a longer id", () => {
    expect(renditionsPrefix("acc-1", "vid-1")).toBe("transcoded/acc-1/vid-1/");
  });

  it("keeps transcoded files apart from the uploaded originals", () => {
    expect(renditionsPrefix("acc-1", "vid-1").startsWith("videos/")).toBe(false);
  });
});

describe("buildRenditionKey", () => {
  it("puts MP4 files in an mp4 folder under the video's prefix", () => {
    expect(buildRenditionKey("acc-1", "vid-1", 720)).toBe("transcoded/acc-1/vid-1/mp4/720p.mp4");
  });

  it("is the same every time", () => {
    expect(buildRenditionKey("a", "v", 360)).toBe(buildRenditionKey("a", "v", 360));
  });

  it("always lives under the video's prefix, so deleting the prefix removes it", () => {
    expect(
      buildRenditionKey("acc-1", "vid-1", 1080).startsWith(renditionsPrefix("acc-1", "vid-1")),
    ).toBe(true);
  });
});

describe("HLS keys", () => {
  it("keeps streaming files in an hls folder under the video's prefix", () => {
    expect(hlsPrefix("acc-1", "vid-1")).toBe("transcoded/acc-1/vid-1/hls/");
    expect(hlsPrefix("acc-1", "vid-1").startsWith(renditionsPrefix("acc-1", "vid-1"))).toBe(true);
  });

  it("puts the master playlist at the top of that folder", () => {
    expect(buildHlsMasterKey("acc-1", "vid-1")).toBe("transcoded/acc-1/vid-1/hls/master.m3u8");
  });

  it("gives each size its own folder and playlist", () => {
    expect(hlsVariantFolder(720)).toBe("720p");
    expect(buildHlsVariantPrefix("acc-1", "vid-1", 720)).toBe("transcoded/acc-1/vid-1/hls/720p/");
    expect(buildHlsPlaylistKey("acc-1", "vid-1", 720)).toBe(
      "transcoded/acc-1/vid-1/hls/720p/index.m3u8",
    );
  });

  it("never lets one size's folder match another's, so listing one can't pick up the other", () => {
    expect(
      buildHlsVariantPrefix("a", "v", 1080).startsWith(buildHlsVariantPrefix("a", "v", 108)),
    ).toBe(false);
  });
});
