import { describe, expect, it } from "vitest";
import { buildRenditionKey } from "@/lib/keys";

describe("buildRenditionKey", () => {
  it("is built from ids and the height, and is the same every time", () => {
    expect(buildRenditionKey("acc-1", "vid-1", 720)).toBe("transcoded/acc-1/vid-1/mp4/720p.mp4");
    expect(buildRenditionKey("acc-1", "vid-1", 720)).toBe(buildRenditionKey("acc-1", "vid-1", 720));
  });

  it("keeps transcoded files apart from the uploaded originals", () => {
    expect(buildRenditionKey("acc-1", "vid-1", 360).startsWith("videos/")).toBe(false);
  });
});
