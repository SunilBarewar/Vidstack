import { describe, expect, it } from "vitest";
import type { VideoStatus } from "@/features/videos/api/videos";
import { canDeleteVideo, videoStatus } from "@/features/videos/utils/status";

describe("videoStatus", () => {
  it.each<[VideoStatus, string]>([
    ["UPLOADING", "Unfinished"],
    ["UPLOADED", "Queued"],
    ["PROCESSING", "Processing"],
    ["READY", "Ready"],
    ["FAILED", "Failed"],
    ["ABORTED", "Cancelled"],
  ])("labels %s as %s", (status, label) => {
    expect(videoStatus[status].label).toBe(label);
  });

  it("gives every status a different badge colour, so they can be told apart", () => {
    const badges = Object.values(videoStatus).map((info) => info.badge);
    expect(new Set(badges).size).toBe(badges.length);
  });
});

describe("canDeleteVideo", () => {
  it.each<[VideoStatus, boolean]>([
    ["UPLOADED", true],
    ["READY", true],
    ["FAILED", true],
    // The worker is writing its files, so deleting now would leave some behind.
    ["PROCESSING", false],
    // Unfinished uploads are continued or cancelled, not deleted.
    ["UPLOADING", false],
    ["ABORTED", false],
  ])("%s -> %s", (status, allowed) => {
    expect(canDeleteVideo(status)).toBe(allowed);
  });
});
