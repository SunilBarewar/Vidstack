import { describe, expect, it } from "vitest";
import { findMatchingUpload, type ResumableUpload } from "@/features/uploads/utils/matchUpload";

const file = { name: "keynote.mp4", size: 1000, lastModified: 1_700_000_000_000 };

function upload(overrides: Partial<ResumableUpload> = {}): ResumableUpload {
  return {
    uploadId: "u1",
    key: "videos/a/1.mp4",
    filename: "keynote.mp4",
    mimeType: "video/mp4",
    sizeBytes: 1000,
    lastModified: 1_700_000_000_000,
    createdAt: "2026-01-01T00:00:00.000Z",
    savedBytes: 500,
    ...overrides,
  };
}

describe("findMatchingUpload", () => {
  it("matches the same name, size and last-modified time", () => {
    expect(findMatchingUpload([upload()], file)?.uploadId).toBe("u1");
  });

  it.each([
    ["a different name", { filename: "other.mp4" }],
    ["a different size", { sizeBytes: 1001 }],
    ["a different last-modified time (an edited video)", { lastModified: 1_700_000_000_001 }],
    ["no recorded last-modified time", { lastModified: null }],
  ])("does not match %s", (_label, overrides) => {
    expect(findMatchingUpload([upload(overrides)], file)).toBeUndefined();
  });

  it("returns nothing when there are no unfinished uploads", () => {
    expect(findMatchingUpload([], file)).toBeUndefined();
  });

  it("prefers the upload with the most saved, then the newest", () => {
    const uploads = [
      upload({ uploadId: "small", savedBytes: 100 }),
      upload({ uploadId: "most", savedBytes: 900, createdAt: "2026-01-01T00:00:00.000Z" }),
      upload({ uploadId: "most-newer", savedBytes: 900, createdAt: "2026-02-01T00:00:00.000Z" }),
    ];
    expect(findMatchingUpload(uploads, file)?.uploadId).toBe("most-newer");
  });
});
