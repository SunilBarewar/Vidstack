import { afterEach, describe, expect, it, vi } from "vitest";
import { abortUpload, completeUpload, listParts, signPart } from "@/features/uploads/api/uploads";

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
});
