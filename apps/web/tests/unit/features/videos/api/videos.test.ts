import { afterEach, describe, expect, it, vi } from "vitest";
import { listVideos } from "@/features/videos/api/videos";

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

describe("listVideos", () => {
  it("asks for the first page with no query string", async () => {
    const fetchMock = stubFetch({ videos: [], nextCursor: null });
    await listVideos();
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/videos");
  });

  it("sends the cursor and limit, encoded", async () => {
    const fetchMock = stubFetch({ videos: [], nextCursor: null });
    await listVideos({ cursor: "a+b/c=", limit: 10 });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/videos?limit=10&cursor=a%2Bb%2Fc%3D");
  });

  it("returns the page the API sent", async () => {
    const page = { videos: [{ id: "v1" }], nextCursor: "next" };
    stubFetch(page);
    await expect(listVideos()).resolves.toEqual(page);
  });
});
