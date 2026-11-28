import { pino } from "pino";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "@/app";
import { s3 } from "@/lib/s3";
import { signToken } from "@/utils/auth/token";
import { setEnv } from "../../helpers/env";

// These cases are rejected before S3 or the database is touched.
function buildApp() {
  return createApp({
    logger: pino({ level: "silent" }),
    checkReadiness: async () => {},
  });
}

async function sessionCookie() {
  return `vidstack_session=${await signToken("account-1")}`;
}

const validBody = { filename: "holiday.mp4", mimeType: "video/mp4", size: 1024 };

describe("POST /api/uploads validation", () => {
  it("returns 401 without a session", async () => {
    const res = await request(buildApp()).post("/api/uploads").send(validBody).expect(401);
    expect(res.body.error.code).toBe("unauthenticated");
  });

  it("rejects files that are not videos", async () => {
    const send = vi.spyOn(s3, "send");
    const res = await request(buildApp())
      .post("/api/uploads")
      .set("cookie", await sessionCookie())
      .send({ ...validBody, mimeType: "image/png" })
      .expect(400);
    expect(res.body.error.details.fieldErrors.mimeType).toEqual([
      "Only video files can be uploaded",
    ]);
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects a missing filename and a non-positive size", async () => {
    const res = await request(buildApp())
      .post("/api/uploads")
      .set("cookie", await sessionCookie())
      .send({ filename: "  ", mimeType: "video/mp4", size: 0 })
      .expect(400);
    expect(res.body.error.details.fieldErrors).toMatchObject({
      filename: ["Filename is required"],
      size: [expect.any(String)],
    });
  });

  it("rejects files larger than UPLOAD_MAX_BYTES", async () => {
    setEnv({ UPLOAD_MAX_BYTES: 1000 });
    const res = await request(buildApp())
      .post("/api/uploads")
      .set("cookie", await sessionCookie())
      .send(validBody)
      .expect(400);
    expect(res.body.error.details.fieldErrors.size).toEqual(["Videos can be at most 1000 bytes"]);
  });
});

describe("GET /api/uploads/:uploadId/parts/:partNumber validation", () => {
  it("returns 401 without a session", async () => {
    await request(buildApp()).get("/api/uploads/upload-1/parts/1").expect(401);
  });

  it.each(["0", "10001", "1.5", "abc"])("rejects part number %s", async (partNumber) => {
    const res = await request(buildApp())
      .get(`/api/uploads/upload-1/parts/${partNumber}`)
      .set("cookie", await sessionCookie())
      .expect(400);
    expect(res.body.error.details.fieldErrors.partNumber).toBeDefined();
  });
});

describe("GET /api/uploads/:uploadId/parts", () => {
  it("returns 401 without a session", async () => {
    await request(buildApp()).get("/api/uploads/upload-1/parts").expect(401);
  });
});

describe("POST /api/uploads/:uploadId/complete validation", () => {
  it("returns 401 without a session", async () => {
    await request(buildApp()).post("/api/uploads/upload-1/complete").send({}).expect(401);
  });

  it.each([
    ["no parts", []],
    ["a part number of 0", [{ PartNumber: 0, ETag: '"a"' }]],
    ["an empty ETag", [{ PartNumber: 1, ETag: "" }]],
    [
      "a repeated part number",
      [
        { PartNumber: 1, ETag: '"a"' },
        { PartNumber: 1, ETag: '"b"' },
      ],
    ],
  ])("rejects %s", async (_case, parts) => {
    const res = await request(buildApp())
      .post("/api/uploads/upload-1/complete")
      .set("cookie", await sessionCookie())
      .send({ parts })
      .expect(400);
    expect(res.body.error.code).toBe("validation_error");
  });
});

describe("DELETE /api/uploads/:uploadId", () => {
  it("returns 401 without a session", async () => {
    await request(buildApp()).delete("/api/uploads/upload-1").expect(401);
  });
});
