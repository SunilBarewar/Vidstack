import { describe, expect, it } from "vitest";
import type { VideoStatus } from "@/features/videos/api/videos";
import { videoStatus } from "@/features/videos/utils/status";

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
