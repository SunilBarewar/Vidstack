import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest } from "@/lib/api";

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiRequest", () => {
  it("returns the data of a success response", async () => {
    stubFetch(200, { success: true, message: "ok", data: { id: "1" } });
    await expect(apiRequest("/things/1")).resolves.toEqual({ id: "1" });
  });

  it("prefixes the path with /api and sends a JSON body", async () => {
    const fetchMock = stubFetch(201, { success: true, message: "Created", data: null });
    await apiRequest("/things", { method: "POST", body: { name: "a" } });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/things",
      expect.objectContaining({
        method: "POST",
        headers: { "content-type": "application/json" },
        body: '{"name":"a"}',
      }),
    );
  });

  it("throws an ApiError with the status, message and code of an error response", async () => {
    stubFetch(404, {
      success: false,
      message: "Upload not found",
      error: { code: "upload_not_found" },
    });
    const error = await apiRequest("/uploads/x/parts").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 404,
      message: "Upload not found",
      code: "upload_not_found",
    });
  });

  it("throws an ApiError when the response isn't the API's JSON shape", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => new Response("Bad Gateway", { status: 502 })),
    );
    await expect(apiRequest("/things")).rejects.toMatchObject({
      status: 502,
      code: "bad_response",
    });
  });
});
