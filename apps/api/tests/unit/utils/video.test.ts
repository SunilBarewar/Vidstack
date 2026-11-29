import type { VideoModel } from "@vidstack/database";
import { describe, expect, it } from "vitest";
import { toPublicVideo } from "@/utils/video";

function video(overrides: Partial<VideoModel>): VideoModel {
  return {
    id: "v1",
    accountId: "a1",
    title: "clip",
    filename: "clip.mp4",
    mimeType: "video/mp4",
    sizeBytes: 1024n,
    fileLastModified: null,
    s3Key: "videos/a1/v1.mp4",
    uploadId: "u1",
    status: "UPLOADING",
    visibility: "PRIVATE",
    uploadedAt: null,
    processingStartedAt: null,
    transcodedAt: null,
    failureReason: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

describe("toPublicVideo failureReason", () => {
  it("sends only the first line of a failed video's reason", () => {
    const result = toPublicVideo(
      video({ status: "FAILED", failureReason: "ffmpeg exited with code 1:\nmore\nlog lines" }),
    );
    expect(result.failureReason).toBe("ffmpeg exited with code 1:");
  });

  it("caps a long first line", () => {
    const result = toPublicVideo(video({ status: "FAILED", failureReason: "x".repeat(500) }));
    expect(result.failureReason).toHaveLength(200);
  });

  it("is null for a video that has not failed, even if an old reason is still stored", () => {
    expect(toPublicVideo(video({ status: "PROCESSING", failureReason: "old" })).failureReason).toBe(
      null,
    );
  });

  it("is null for a failed video with no usable reason", () => {
    expect(toPublicVideo(video({ status: "FAILED", failureReason: null })).failureReason).toBe(
      null,
    );
    expect(toPublicVideo(video({ status: "FAILED", failureReason: "\n  " })).failureReason).toBe(
      null,
    );
  });

  it("never sends the internal fields", () => {
    const keys = Object.keys(toPublicVideo(video({})));
    expect(keys).not.toContain("s3Key");
    expect(keys).not.toContain("uploadId");
  });
});
