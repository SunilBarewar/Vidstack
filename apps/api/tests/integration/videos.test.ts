import { randomUUID } from "node:crypto";
import { db, disconnectDatabase, type Prisma } from "@vidstack/database";
import { pino } from "pino";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "@/app";
import { signToken } from "@/utils/auth/token";

const app = createApp({
  logger: pino({ level: "silent" }),
  checkReadiness: async () => {},
});

const EMAIL_DOMAIN = "@videos-test.example";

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

/** Calls the list endpoint as `accountId` and checks the status. */
async function list(accountId: string, query = "", status = 200) {
  return request(app)
    .get(`/api/videos${query}`)
    .set("cookie", await sessionCookie(accountId))
    .expect(status);
}

beforeEach(deleteTestAccounts);
afterAll(async () => {
  await deleteTestAccounts();
  await disconnectDatabase();
});

describe("GET /api/videos (Postgres)", () => {
  it("lists the account's videos, newest first, with their status", async () => {
    const account = await createAccount();
    const older = await createVideo(account.id, {
      filename: "old.mp4",
      createdAt: new Date("2026-01-01T00:00:00Z"),
      status: "UPLOADED",
      uploadedAt: new Date("2026-01-01T00:05:00Z"),
    });
    const newer = await createVideo(account.id, {
      filename: "new.mp4",
      sizeBytes: 5_000_000_000n,
      createdAt: new Date("2026-02-01T00:00:00Z"),
    });

    const res = await list(account.id);

    expect(res.body.data.nextCursor).toBeNull();
    expect(res.body.data.videos).toMatchObject([
      { id: newer.id, filename: "new.mp4", sizeBytes: 5_000_000_000, status: "UPLOADING" },
      {
        id: older.id,
        filename: "old.mp4",
        status: "UPLOADED",
        uploadedAt: "2026-01-01T00:05:00.000Z",
      },
    ]);
  });

  it("sends why a failed video failed, as one short line, and nothing for other videos", async () => {
    const account = await createAccount();
    const failed = await createVideo(account.id, {
      status: "FAILED",
      uploadedAt: new Date(),
      failureReason: `ffmpeg exited with code 1:\n${"x".repeat(500)}`,
    });
    const processing = await createVideo(account.id, {
      status: "PROCESSING",
      uploadedAt: new Date(),
      failureReason: "left over from an earlier attempt",
    });

    const res = await list(account.id);

    const byId = new Map(res.body.data.videos.map((v: { id: string }) => [v.id, v]));
    expect(byId.get(failed.id)).toMatchObject({ failureReason: "ffmpeg exited with code 1:" });
    expect(byId.get(processing.id)).toMatchObject({ failureReason: null });
  });

  it("leaves out cancelled uploads", async () => {
    const account = await createAccount();
    await createVideo(account.id, { status: "ABORTED" });
    const kept = await createVideo(account.id, { status: "UPLOADED", uploadedAt: new Date() });

    const res = await list(account.id);

    expect(res.body.data.videos.map((v: { id: string }) => v.id)).toEqual([kept.id]);
  });

  it("never lists another account's videos", async () => {
    const owner = await createAccount("owner");
    const other = await createAccount("other");
    await createVideo(owner.id);

    const res = await list(other.id);

    expect(res.body.data.videos).toEqual([]);
  });

  it("doesn't expose the S3 key or upload id", async () => {
    const account = await createAccount();
    await createVideo(account.id);

    const res = await list(account.id);

    const [video] = res.body.data.videos;
    expect(video).not.toHaveProperty("s3Key");
    expect(video).not.toHaveProperty("uploadId");
    expect(video).not.toHaveProperty("accountId");
  });

  it("pages through every video exactly once, even ones created at the same instant", async () => {
    const account = await createAccount();
    const sameInstant = new Date("2026-03-01T00:00:00Z");
    const created = [
      ...(await Promise.all(
        Array.from({ length: 3 }, () => createVideo(account.id, { createdAt: sameInstant })),
      )),
      await createVideo(account.id, { createdAt: new Date("2026-02-01T00:00:00Z") }),
      await createVideo(account.id, { createdAt: new Date("2026-01-01T00:00:00Z") }),
    ];

    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const query: string = cursor ? `?limit=2&cursor=${cursor}` : "?limit=2";
      // Each page needs the cursor from the one before, so these can't run in parallel.
      // oxlint-disable-next-line eslint/no-await-in-loop
      const res = await list(account.id, query);
      seen.push(...res.body.data.videos.map((v: { id: string }) => v.id));
      cursor = res.body.data.nextCursor;
      pages++;
    } while (cursor);

    expect(pages).toBe(3);
    expect(seen).toHaveLength(5);
    expect(new Set(seen)).toEqual(new Set(created.map((v) => v.id)));
  });

  it("has no next page when the last page is exactly full", async () => {
    const account = await createAccount();
    await createVideo(account.id);
    await createVideo(account.id);

    const res = await list(account.id, "?limit=2");

    expect(res.body.data.videos).toHaveLength(2);
    expect(res.body.data.nextCursor).toBeNull();
  });

  it("can't be used to read another account's videos through a cursor", async () => {
    const owner = await createAccount("owner");
    const other = await createAccount("other");
    await createVideo(owner.id, { createdAt: new Date("2026-01-01T00:00:00Z") });
    const ownerNewest = await createVideo(owner.id, {
      createdAt: new Date("2026-02-01T00:00:00Z"),
    });
    const first = await list(owner.id, "?limit=1");
    const stolen = first.body.data.nextCursor;
    expect(first.body.data.videos[0].id).toBe(ownerNewest.id);

    const res = await list(other.id, `?cursor=${stolen}`);

    expect(res.body.data.videos).toEqual([]);
  });

  it.each([
    ["not base64 JSON", "?cursor=nope"],
    ["JSON with the wrong shape", `?cursor=${Buffer.from('{"x":1}').toString("base64url")}`],
    ["a limit of zero", "?limit=0"],
    ["a limit over 50", "?limit=51"],
  ])("rejects %s with 400", async (_label, query) => {
    const account = await createAccount();
    const res = await list(account.id, query, 400);
    expect(res.body.success).toBe(false);
  });

  it("requires a login", async () => {
    await request(app).get("/api/videos").expect(401);
  });
});
