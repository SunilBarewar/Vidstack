import { randomUUID } from "node:crypto";
import { AbortMultipartUploadCommand, CreateMultipartUploadCommand } from "@aws-sdk/client-s3";
import { db, disconnectDatabase } from "@vidstack/database";
import { pino } from "pino";
import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "@/app";
import { s3 } from "@/lib/s3";
import { signToken } from "@/utils/auth/token";

// Postgres is real; S3 is stubbed so the tests need no AWS account.
const app = createApp({
  logger: pino({ level: "silent" }),
  checkReadiness: async () => {},
});

const EMAIL_DOMAIN = "@uploads-test.example";

async function deleteTestAccounts() {
  // Deleting the accounts also deletes their videos.
  await db.account.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } });
}

async function createAccount() {
  return db.account.create({
    data: { name: "Ada", email: `ada${EMAIL_DOMAIN}`, password: "not-a-real-hash" },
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

describe("POST /api/uploads (Postgres)", () => {
  beforeEach(deleteTestAccounts);
  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await deleteTestAccounts();
    await disconnectDatabase();
  });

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
