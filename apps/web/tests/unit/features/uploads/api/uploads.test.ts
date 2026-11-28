import { afterEach, describe, expect, it, vi } from "vitest";
import {
  abortUpload,
  completeUpload,
  createUpload,
  listParts,
  listUnfinishedUploads,
  signPart,
} from "@/features/uploads/api/uploads";

function stubFetch(data: unknown) {
  const fetchMock = vi.fn<typeof fetch>(
    async () => new Response(JSON.stringify({ success: true, message: "ok", data })),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const unfinished = (uploadId: string) => ({
  uploadId,
  key: `videos/a/${uploadId}.mp4`,
  filename: "clip.mp4",
  mimeType: "video/mp4",
  sizeBytes: 1024,
  lastModified: 1_700_000_000_000,
  createdAt: "2026-01-01T00:00:00.000Z",
});

describe("upload API calls", () => {
  it("URL-encodes the upload id", async () => {
    const fetchMock = stubFetch({ url: "https://s3.test/part", expiresIn: 900 });
    await signPart("a/b+c", 3);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/uploads/a%2Fb%2Bc/parts/3");
  });

  it("unwraps the parts list", async () => {
    stubFetch({ parts: [{ PartNumber: 1, ETag: '"a"', Size: 5 }] });
    await expect(listParts("u1")).resolves.toEqual([{ PartNumber: 1, ETag: '"a"', Size: 5 }]);
  });

  it("posts the parts to complete an upload", async () => {
    const fetchMock = stubFetch({ location: "https://s3.test/key" });
    await completeUpload("u1", [{ PartNumber: 1, ETag: '"a"' }]);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/uploads/u1/complete",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ parts: [{ PartNumber: 1, ETag: '"a"' }] }),
      }),
    );
  });

  it("sends DELETE to cancel an upload", async () => {
    const fetchMock = stubFetch({ video: {} });
    await abortUpload("u1");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/uploads/u1",
      expect.objectContaining({ method: "DELETE" }),
    );
  });
  it("sends the file's last-modified time when starting an upload", async () => {
    const fetchMock = stubFetch({ uploadId: "u1", key: "k" });
    await createUpload({ filename: "a.mp4", mimeType: "video/mp4", size: 5, lastModified: 123 });
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({ filename: "a.mp4", mimeType: "video/mp4", size: 5, lastModified: 123 }),
    );
  });

  it("lists unfinished uploads", async () => {
    const fetchMock = stubFetch({ uploads: [unfinished("list-a")] });
    await expect(listUnfinishedUploads()).resolves.toEqual([unfinished("list-a")]);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/uploads/in-progress");
  });

  it("leaves out uploads this session already cancelled or completed", async () => {
    stubFetch(null);
    await abortUpload("ended-cancelled");
    stubFetch({ location: "x" });
    await completeUpload("ended-completed", [{ PartNumber: 1, ETag: '"a"' }]);

    stubFetch({
      uploads: [unfinished("ended-cancelled"), unfinished("ended-completed"), unfinished("kept")],
    });
    const uploads = await listUnfinishedUploads();
    expect(uploads.map((u) => u.uploadId)).toEqual(["kept"]);
  });

  it("lists an upload again if cancelling it failed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(
        async () =>
          new Response(
            JSON.stringify({ success: false, message: "boom", error: { code: "server_error" } }),
            { status: 500 },
          ),
      ),
    );
    await expect(abortUpload("cancel-failed")).rejects.toThrow("boom");

    stubFetch({ uploads: [unfinished("cancel-failed")] });
    expect((await listUnfinishedUploads()).map((u) => u.uploadId)).toEqual(["cancel-failed"]);
  });
});
