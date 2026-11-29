import { describe, expect, it } from "vitest";
import { buildRenditionKey, renditionsPrefix } from "../../src/index.js";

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
