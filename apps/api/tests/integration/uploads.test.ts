import { randomUUID } from "node:crypto";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  ListPartsCommand,
  NoSuchUpload,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { db, disconnectDatabase, type Prisma } from "@vidstack/database";
import { pino } from "pino";
import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "@/app";
import { s3 } from "@/lib/s3";
import { enqueueTranscode } from "@/lib/transcode-queue";
import { signToken } from "@/utils/auth/token";

// Postgres is real; S3 is stubbed so the tests need no AWS account.
// The queue needs Redis, so it is stubbed here.
vi.mock("@/lib/transcode-queue");

const app = createApp({
  logger: pino({ level: "silent" }),
  checkReadiness: async () => {},
});

const EMAIL_DOMAIN = "@uploads-test.example";

async function deleteTestAccounts() {
  // Deleting the accounts also deletes their videos.
  await db.account.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } });
}

async function createAccount(name = "ada") {
  return db.account.create({
    data: { name, email: `${name}${EMAIL_DOMAIN}`, password: "not-a-real-hash" },
  });
}

async function sessionCookie(accountId: string) {
  return `vidstack_session=${await signToken(accountId)}`;
}

/** Inserts an in-progress upload for the account, as POST /api/uploads would. */
async function createVideo(
  accountId: string,
  overrides: Partial<Prisma.VideoUncheckedCreateInput> = {},
) {
  const id = randomUUID();
  return db.video.create({
    data: {
      id,
      accountId,
      title: "clip",
      filename: "clip.mp4",
      mimeType: "video/mp4",
      sizeBytes: 1024n,
      s3Key: `videos/${accountId}/${id}.mp4`,
      uploadId: `upload-${id}`,
      ...overrides,
    },
  });
}

/** Stubs `s3.send`, answering CreateMultipartUpload with `uploadId`. */
function stubS3(uploadId = "upload-1") {
  // `send` is overloaded per command, so the stub can't match its type exactly.
  return vi.spyOn(s3, "send").mockImplementation((async (command: unknown) => {
    if (command instanceof CreateMultipartUploadCommand) return { UploadId: uploadId };
    return {};
  }) as typeof s3.send);
}

beforeEach(async () => {
  vi.mocked(enqueueTranscode).mockReset().mockResolvedValue();
  await deleteTestAccounts();
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(async () => {
  await deleteTestAccounts();
  await disconnectDatabase();
});

describe("POST /api/uploads (Postgres)", () => {
  it("starts a multipart upload and records the video", async () => {
    const send = stubS3("upload-1");
    const account = await createAccount();

    const res = await request(app)
      .post("/api/uploads")
      .set("cookie", `vidstack_session=${await signToken(account.id)}`)
      .send({ filename: "My Holiday.MP4", mimeType: "video/mp4", size: 5_000_000_000 })
      .expect(201);

    const { uploadId, key, video } = res.body.data;
    expect(uploadId).toBe("upload-1");
    expect(key).toBe(`videos/${account.id}/${video.id}.mp4`);
    expect(video).toMatchObject({
      title: "My Holiday",
      filename: "My Holiday.MP4",
      mimeType: "video/mp4",
      sizeBytes: 5_000_000_000,
      status: "UPLOADING",
      uploadedAt: null,
    });

    const command = send.mock.calls[0]?.[0];
    expect(command).toBeInstanceOf(CreateMultipartUploadCommand);
    expect(command?.input).toEqual({ Bucket: "vidstack-test", Key: key, ContentType: "video/mp4" });

    const stored = await db.video.findUniqueOrThrow({ where: { id: video.id } });
    expect(stored).toMatchObject({ accountId: account.id, s3Key: key, uploadId: "upload-1" });
  });

  it("stores when the file was last modified so the same file can be recognised later", async () => {
    stubS3("upload-3");
    const account = await createAccount();
    const lastModified = 1_700_000_123_456;

    const res = await request(app)
      .post("/api/uploads")
      .set("cookie", await sessionCookie(account.id))
      .send({ filename: "clip.mp4", mimeType: "video/mp4", size: 1024, lastModified })
      .expect(201);

    const stored = await db.video.findUniqueOrThrow({ where: { id: res.body.data.video.id } });
    expect(stored.fileLastModified?.getTime()).toBe(lastModified);
  });

  it("still starts an upload when no last-modified time is sent", async () => {
    stubS3("upload-4");
    const account = await createAccount();

    const res = await request(app)
      .post("/api/uploads")
      .set("cookie", await sessionCookie(account.id))
      .send({ filename: "clip.mp4", mimeType: "video/mp4", size: 1024 })
      .expect(201);

    const stored = await db.video.findUniqueOrThrow({ where: { id: res.body.data.video.id } });
    expect(stored.fileLastModified).toBeNull();
  });

  it("aborts the S3 upload when the video can't be saved", async () => {
    const send = stubS3("upload-2");
    // A valid session for an account that doesn't exist makes the insert fail.
    const cookie = `vidstack_session=${await signToken(randomUUID())}`;

    await request(app)
      .post("/api/uploads")
      .set("cookie", cookie)
      .send({ filename: "clip.mov", mimeType: "video/quicktime", size: 1024 })
      .expect(500);

    const abort = send.mock.calls.map(([command]) => command).at(-1);
    expect(abort).toBeInstanceOf(AbortMultipartUploadCommand);
    expect(abort?.input).toMatchObject({ Bucket: "vidstack-test", UploadId: "upload-2" });
    expect(await db.video.count({ where: { uploadId: "upload-2" } })).toBe(0);
  });
});

describe("GET /api/uploads/in-progress (Postgres)", () => {
  it("lists the account's unfinished uploads, newest first, with what's needed to continue them", async () => {
    const account = await createAccount();
    const older = await createVideo(account.id, {
      filename: "old.mp4",
      sizeBytes: 2048n,
      fileLastModified: new Date(1_700_000_000_000),
      createdAt: new Date("2026-01-01T00:00:00Z"),
    });
    const newer = await createVideo(account.id, {
      filename: "new.mp4",
      createdAt: new Date("2026-02-01T00:00:00Z"),
    });

    const res = await request(app)
      .get("/api/uploads/in-progress")
      .set("cookie", await sessionCookie(account.id))
      .expect(200);

    expect(res.body.data.uploads).toEqual([
      {
        uploadId: newer.uploadId,
        key: newer.s3Key,
        filename: "new.mp4",
        mimeType: "video/mp4",
        sizeBytes: 1024,
        lastModified: null,
        createdAt: "2026-02-01T00:00:00.000Z",
      },
      {
        uploadId: older.uploadId,
        key: older.s3Key,
        filename: "old.mp4",
        mimeType: "video/mp4",
        sizeBytes: 2048,
        lastModified: 1_700_000_000_000,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ]);
  });

  it("leaves out finished and cancelled uploads", async () => {
    const account = await createAccount();
    await createVideo(account.id, { status: "UPLOADED", uploadedAt: new Date() });
    await createVideo(account.id, { status: "ABORTED" });
    const active = await createVideo(account.id);

    const res = await request(app)
      .get("/api/uploads/in-progress")
      .set("cookie", await sessionCookie(account.id))
      .expect(200);

    expect(res.body.data.uploads.map((u: { uploadId: string }) => u.uploadId)).toEqual([
      active.uploadId,
    ]);
  });

  it("never lists another account's uploads", async () => {
    const owner = await createAccount("owner");
    const other = await createAccount("other");
    await createVideo(owner.id);

    const res = await request(app)
      .get("/api/uploads/in-progress")
      .set("cookie", await sessionCookie(other.id))
      .expect(200);

    expect(res.body.data.uploads).toEqual([]);
  });

  it("requires a login", async () => {
    await request(app).get("/api/uploads/in-progress").expect(401);
  });
});

describe("GET /api/uploads/:uploadId/parts/:partNumber (Postgres)", () => {
  it("returns a presigned URL for the part", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id);

    const res = await request(app)
      .get(`/api/uploads/${video.uploadId}/parts/3`)
      .set("cookie", await sessionCookie(account.id))
      .expect(200);

    expect(res.body.data.expiresIn).toBe(900);
    const url = new URL(res.body.data.url);
    expect(url.hostname).toBe("vidstack-test.s3.us-east-1.amazonaws.com");
    expect(url.pathname).toBe(`/${video.s3Key}`);
    expect(url.searchParams.get("partNumber")).toBe("3");
    expect(url.searchParams.get("uploadId")).toBe(video.uploadId);
    expect(url.searchParams.get("X-Amz-Expires")).toBe("900");
    expect(url.searchParams.get("X-Amz-Signature")).toBeTruthy();
  });

  it("returns 404 for another account's upload", async () => {
    const owner = await createAccount("owner");
    const other = await createAccount("other");
    const video = await createVideo(owner.id);

    const res = await request(app)
      .get(`/api/uploads/${video.uploadId}/parts/1`)
      .set("cookie", await sessionCookie(other.id))
      .expect(404);
    expect(res.body.error.code).toBe("upload_not_found");
  });

  it("returns 404 for an unknown upload", async () => {
    const account = await createAccount();
    await request(app)
      .get("/api/uploads/no-such-upload/parts/1")
      .set("cookie", await sessionCookie(account.id))
      .expect(404);
  });

  it("returns 409 once the upload is finished", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id, { status: "UPLOADED", uploadedAt: new Date() });

    const res = await request(app)
      .get(`/api/uploads/${video.uploadId}/parts/1`)
      .set("cookie", await sessionCookie(account.id))
      .expect(409);
    expect(res.body.error.code).toBe("upload_not_active");
  });
});

describe("GET /api/uploads/:uploadId/parts (Postgres)", () => {
  it("returns every uploaded part across pages", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id);
    // Two pages: parts 1-2, then part 3.
    const send = vi.spyOn(s3, "send").mockImplementation((async (command: unknown) => {
      if (!(command instanceof ListPartsCommand)) throw new Error("unexpected command");
      return command.input.PartNumberMarker
        ? { IsTruncated: false, Parts: [{ PartNumber: 3, ETag: '"c"', Size: 10 }] }
        : {
            IsTruncated: true,
            NextPartNumberMarker: "2",
            Parts: [
              { PartNumber: 1, ETag: '"a"', Size: 5_242_880, LastModified: new Date() },
              { PartNumber: 2, ETag: '"b"', Size: 5_242_880 },
            ],
          };
    }) as typeof s3.send);

    const res = await request(app)
      .get(`/api/uploads/${video.uploadId}/parts`)
      .set("cookie", await sessionCookie(account.id))
      .expect(200);

    expect(res.body.data.parts).toEqual([
      { PartNumber: 1, ETag: '"a"', Size: 5_242_880 },
      { PartNumber: 2, ETag: '"b"', Size: 5_242_880 },
      { PartNumber: 3, ETag: '"c"', Size: 10 },
    ]);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0]?.[0].input).toMatchObject({
      Bucket: "vidstack-test",
      Key: video.s3Key,
      UploadId: video.uploadId,
    });
  });

  it("stops after the last page even though S3 still sends a next marker", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id);
    // Real S3 sets NextPartNumberMarker on every page, including the last one. Answer the
    // same page for any marker, so following the marker alone would never stop.
    const send = vi.spyOn(s3, "send").mockImplementation((async (command: unknown) => {
      if (!(command instanceof ListPartsCommand)) throw new Error("unexpected command");
      return {
        IsTruncated: false,
        NextPartNumberMarker: "2",
        Parts: [
          { PartNumber: 1, ETag: '"a"', Size: 5_242_880 },
          { PartNumber: 2, ETag: '"b"', Size: 1_000 },
        ],
      };
    }) as typeof s3.send);

    const res = await request(app)
      .get(`/api/uploads/${video.uploadId}/parts`)
      .set("cookie", await sessionCookie(account.id))
      .expect(200);

    expect(res.body.data.parts).toHaveLength(2);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("returns 404 when S3 no longer has the upload", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id);
    vi.spyOn(s3, "send").mockRejectedValue(
      new NoSuchUpload({ message: "The specified upload does not exist", $metadata: {} }),
    );

    const res = await request(app)
      .get(`/api/uploads/${video.uploadId}/parts`)
      .set("cookie", await sessionCookie(account.id))
      .expect(404);
    expect(res.body.error.code).toBe("upload_not_found");
  });

  it("returns 404 for another account's upload without calling S3", async () => {
    const owner = await createAccount("owner");
    const other = await createAccount("other");
    const video = await createVideo(owner.id);
    const send = vi.spyOn(s3, "send");

    await request(app)
      .get(`/api/uploads/${video.uploadId}/parts`)
      .set("cookie", await sessionCookie(other.id))
      .expect(404);
    expect(send).not.toHaveBeenCalled();
  });
});

const noSuchUpload = () =>
  new NoSuchUpload({ message: "The specified upload does not exist", $metadata: {} });

describe("POST /api/uploads/:uploadId/complete (Postgres)", () => {
  it("completes the upload with the parts in order and marks the video uploaded", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id);
    const location = `https://vidstack-test.s3.amazonaws.com/${video.s3Key}`;
    const send = vi
      .spyOn(s3, "send")
      .mockImplementation((async () => ({ Location: location })) as typeof s3.send);

    const res = await request(app)
      .post(`/api/uploads/${video.uploadId}/complete`)
      .set("cookie", await sessionCookie(account.id))
      .send({
        parts: [
          { PartNumber: 2, ETag: '"b"' },
          { PartNumber: 1, ETag: '"a"' },
        ],
      })
      .expect(200);

    expect(res.body.data.location).toBe(location);
    expect(res.body.data.video).toMatchObject({ id: video.id, status: "UPLOADED" });
    expect(res.body.data.video.uploadedAt).toBeTruthy();

    const command = send.mock.calls[0]?.[0];
    expect(command).toBeInstanceOf(CompleteMultipartUploadCommand);
    expect(command?.input).toEqual({
      Bucket: "vidstack-test",
      Key: video.s3Key,
      UploadId: video.uploadId,
      MultipartUpload: {
        Parts: [
          { PartNumber: 1, ETag: '"a"' },
          { PartNumber: 2, ETag: '"b"' },
        ],
      },
    });

    const stored = await db.video.findUniqueOrThrow({ where: { id: video.id } });
    expect(stored.status).toBe("UPLOADED");
    expect(stored.uploadedAt).toBeInstanceOf(Date);

    expect(enqueueTranscode).toHaveBeenCalledExactlyOnceWith(video.id);
  });

  it("still reports success when the video can't be queued for transcoding", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id);
    vi.spyOn(s3, "send").mockImplementation((async () => ({})) as typeof s3.send);
    vi.mocked(enqueueTranscode).mockRejectedValue(new Error("redis is down"));

    const res = await request(app)
      .post(`/api/uploads/${video.uploadId}/complete`)
      .set("cookie", await sessionCookie(account.id))
      .send({ parts: [{ PartNumber: 1, ETag: '"a"' }] })
      .expect(200);
    expect(res.body.data.video.status).toBe("UPLOADED");
  });

  it("returns 400 when S3 rejects the parts and keeps the upload in progress", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id);
    vi.spyOn(s3, "send").mockRejectedValue(
      new S3ServiceException({
        name: "InvalidPart",
        $fault: "client",
        $metadata: {},
        message: "One or more of the specified parts could not be found",
      }),
    );

    const res = await request(app)
      .post(`/api/uploads/${video.uploadId}/complete`)
      .set("cookie", await sessionCookie(account.id))
      .send({ parts: [{ PartNumber: 1, ETag: '"wrong"' }] })
      .expect(400);
    expect(res.body.error.code).toBe("invalid_parts");
    expect(enqueueTranscode).not.toHaveBeenCalled();

    const stored = await db.video.findUniqueOrThrow({ where: { id: video.id } });
    expect(stored.status).toBe("UPLOADING");
  });

  it("returns 404 when S3 no longer has the upload", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id);
    vi.spyOn(s3, "send").mockRejectedValue(noSuchUpload());

    await request(app)
      .post(`/api/uploads/${video.uploadId}/complete`)
      .set("cookie", await sessionCookie(account.id))
      .send({ parts: [{ PartNumber: 1, ETag: '"a"' }] })
      .expect(404);
  });
});

describe("DELETE /api/uploads/:uploadId (Postgres)", () => {
  it("aborts the upload on S3 and marks the video aborted", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id);
    const send = vi.spyOn(s3, "send").mockImplementation((async () => ({})) as typeof s3.send);

    const res = await request(app)
      .delete(`/api/uploads/${video.uploadId}`)
      .set("cookie", await sessionCookie(account.id))
      .expect(200);
    expect(res.body.data.video).toMatchObject({ id: video.id, status: "ABORTED" });

    const command = send.mock.calls[0]?.[0];
    expect(command).toBeInstanceOf(AbortMultipartUploadCommand);
    expect(command?.input).toEqual({
      Bucket: "vidstack-test",
      Key: video.s3Key,
      UploadId: video.uploadId,
    });
    const stored = await db.video.findUniqueOrThrow({ where: { id: video.id } });
    expect(stored.status).toBe("ABORTED");
  });

  it("still marks the video aborted when S3 no longer has the upload", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id);
    vi.spyOn(s3, "send").mockRejectedValue(noSuchUpload());

    await request(app)
      .delete(`/api/uploads/${video.uploadId}`)
      .set("cookie", await sessionCookie(account.id))
      .expect(200);
    const stored = await db.video.findUniqueOrThrow({ where: { id: video.id } });
    expect(stored.status).toBe("ABORTED");
  });

  it("returns 404 for another account's upload without calling S3", async () => {
    const owner = await createAccount("owner");
    const other = await createAccount("other");
    const video = await createVideo(owner.id);
    const send = vi.spyOn(s3, "send");

    await request(app)
      .delete(`/api/uploads/${video.uploadId}`)
      .set("cookie", await sessionCookie(other.id))
      .expect(404);
    expect(send).not.toHaveBeenCalled();
    const stored = await db.video.findUniqueOrThrow({ where: { id: video.id } });
    expect(stored.status).toBe("UPLOADING");
  });

  it("returns 409 for an upload that is already finished", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id, { status: "UPLOADED", uploadedAt: new Date() });

    await request(app)
      .delete(`/api/uploads/${video.uploadId}`)
      .set("cookie", await sessionCookie(account.id))
      .expect(409);
  });
});
