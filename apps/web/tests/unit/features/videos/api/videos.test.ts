import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteVideo, listVideos } from "@/features/videos/api/videos";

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

describe("deleteVideo", () => {
  it("sends a DELETE for the video, with its id encoded", async () => {
    const fetchMock = stubFetch({ id: "a/b" });

    await expect(deleteVideo("a/b")).resolves.toEqual({ id: "a/b" });

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/videos/a%2Fb");
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("DELETE");
  });

  it("throws the API's error, so the row can say why", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(
        async () =>
          new Response(
            JSON.stringify({
              success: false,
              message: "This video is being processed. Try again when it's done.",
              error: { code: "video_processing" },
            }),
            { status: 409 },
          ),
      ),
    );

    await expect(deleteVideo("v1")).rejects.toMatchObject({
      status: 409,
      code: "video_processing",
    });
  });
});
