import { randomUUID } from "node:crypto";
import { db, disconnectDatabase, type Prisma } from "@vidstack/database";
import { pino } from "pino";
import request from "supertest";
import { DeleteObjectsCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "@/app";
import { s3 } from "@/lib/s3";
import { verifyPlaybackToken } from "@/lib/playback-token";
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
afterEach(() => {
  vi.restoreAllMocks();
});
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

describe("DELETE /api/videos/:id (Postgres)", () => {
  /** Stubs S3 so listing the transcoded folder returns `listed`; returns the delete requests. */
  function stubS3(listed: string[] = []) {
    return vi.spyOn(s3, "send").mockImplementation((async (command: unknown) => {
      if (command instanceof ListObjectsV2Command) {
        return { Contents: listed.map((Key) => ({ Key })) };
      }
      return {};
    }) as typeof s3.send);
  }

  const remove = async (accountId: string, id: string, status = 200) =>
    request(app)
      .delete(`/api/videos/${id}`)
      .set("cookie", await sessionCookie(accountId))
      .expect(status);

  it("deletes the video's files from S3 and its record, with its renditions", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id, { status: "READY", uploadedAt: new Date() });
    const rendition = `transcoded/${account.id}/${video.id}/mp4/720p.mp4`;
    await db.videoRendition.create({
      data: {
        videoId: video.id,
        format: "MP4",
        height: 720,
        width: 1280,
        s3Key: rendition,
        sizeBytes: 1000n,
        durationSeconds: 5,
      },
    });
    const send = stubS3([rendition]);

    const res = await remove(account.id, video.id);

    expect(res.body.data).toEqual({ id: video.id });
    const calls = send.mock.calls.map(([command]) => command);
    const list = calls.find((c) => c instanceof ListObjectsV2Command);
    expect(list?.input.Prefix).toBe(`transcoded/${account.id}/${video.id}/`);
    const del = calls.find((c) => c instanceof DeleteObjectsCommand);
    expect(del?.input.Delete?.Objects?.map((o) => o.Key)).toEqual([video.s3Key, rendition]);

    expect(await db.video.findUnique({ where: { id: video.id } })).toBeNull();
    expect(await db.videoRendition.count({ where: { videoId: video.id } })).toBe(0);
  });

  it.each(["UPLOADED", "FAILED"] as const)("deletes a %s video too", async (status) => {
    const account = await createAccount();
    const video = await createVideo(account.id, { status, uploadedAt: new Date() });
    stubS3();
    await remove(account.id, video.id);
    expect(await db.video.findUnique({ where: { id: video.id } })).toBeNull();
  });

  it("refuses a video that is being processed, and touches nothing", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id, { status: "PROCESSING", uploadedAt: new Date() });
    const send = stubS3();

    const res = await remove(account.id, video.id, 409);

    expect(res.body.error.code).toBe("video_processing");
    expect(send).not.toHaveBeenCalled();
    expect(await db.video.findUnique({ where: { id: video.id } })).not.toBeNull();
  });

  it("refuses an unfinished upload, which is cancelled rather than deleted", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id, { status: "UPLOADING" });
    stubS3();
    const res = await remove(account.id, video.id, 409);
    expect(res.body.error.code).toBe("upload_in_progress");
  });

  it("answers 404 for a cancelled upload, a missing video and another account's video", async () => {
    const account = await createAccount("ada");
    const other = await createAccount("grace");
    const aborted = await createVideo(account.id, { status: "ABORTED" });
    const theirs = await createVideo(other.id, { status: "READY", uploadedAt: new Date() });
    const send = stubS3();

    await remove(account.id, aborted.id, 404);
    await remove(account.id, randomUUID(), 404);
    const res = await remove(account.id, theirs.id, 404);

    expect(res.body.error.code).toBe("video_not_found");
    expect(send).not.toHaveBeenCalled();
    expect(await db.video.findUnique({ where: { id: theirs.id } })).not.toBeNull();
  });

  it("keeps the video, so it can be deleted again, when S3 fails", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id, { status: "READY", uploadedAt: new Date() });
    vi.spyOn(s3, "send").mockRejectedValue(new Error("S3 is down"));

    await remove(account.id, video.id, 500);

    expect(await db.video.findUnique({ where: { id: video.id } })).not.toBeNull();
  });

  it("requires a session", async () => {
    await request(app).delete(`/api/videos/${randomUUID()}`).expect(401);
  });
});

describe("GET /api/videos/:id/playback (Postgres)", () => {
  const playback = async (accountId: string, id: string, status = 200) =>
    request(app)
      .get(`/api/videos/${id}/playback`)
      .set("cookie", await sessionCookie(accountId))
      .expect(status);

  async function addRendition(videoId: string, accountId: string, height: number) {
    return db.videoRendition.create({
      data: {
        videoId,
        format: "HLS",
        height,
        width: Math.round((height * 16) / 9),
        s3Key: `transcoded/${accountId}/${videoId}/hls/${height}p/index.m3u8`,
        sizeBytes: 1000n,
        durationSeconds: 12.5,
      },
    });
  }

  it("returns the address of the master playlist, with a token for just this video", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id, { status: "READY", uploadedAt: new Date() });
    await addRendition(video.id, account.id, 480);
    await addRendition(video.id, account.id, 1080);

    const res = await playback(account.id, video.id);

    const { hlsUrl, durationSeconds, title, expiresIn } = res.body.data;
    expect(title).toBe("clip");
    expect(durationSeconds).toBe(12.5);
    expect(expiresIn).toBe(6 * 60 * 60);
    const url = new URL(hlsUrl, "http://localhost");
    expect(url.pathname).toBe(`/api/hls/${video.id}/master.m3u8`);
    expect(await verifyPlaybackToken(url.searchParams.get("token") ?? "")).toBe(video.id);
    // The old direct links are gone: the player only gets the playlist.
    expect(res.body.data).not.toHaveProperty("sources");
  });

  it("returns an address the HLS route accepts", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id, { status: "READY", uploadedAt: new Date() });
    await addRendition(video.id, account.id, 720);
    vi.spyOn(s3, "send").mockImplementation((async () => ({
      Body: { transformToString: async () => "#EXTM3U\n720p/index.m3u8\n" },
    })) as unknown as typeof s3.send);

    const res = await playback(account.id, video.id);
    const playlist = await request(app).get(res.body.data.hlsUrl).expect(200);

    expect(playlist.text).toContain("720p/index.m3u8?token=");
  });

  it("isn't available until the video is ready", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id, { status: "PROCESSING", uploadedAt: new Date() });
    const res = await playback(account.id, video.id, 409);
    expect(res.body.error.code).toBe("video_not_ready");
  });

  it("answers 404 for another account's video and a missing one", async () => {
    const owner = await createAccount("owner");
    const other = await createAccount("other");
    const video = await createVideo(owner.id, { status: "READY", uploadedAt: new Date() });
    await addRendition(video.id, owner.id, 720);

    const theirs = await playback(other.id, video.id, 404);
    const missing = await playback(owner.id, randomUUID(), 404);

    expect(theirs.body.error.code).toBe("video_not_found");
    expect(missing.body.error.code).toBe("video_not_found");
  });

  it("requires a session", async () => {
    await request(app).get(`/api/videos/${randomUUID()}/playback`).expect(401);
  });
});

describe("PATCH /api/videos/:id (Postgres)", () => {
  const patch = async (accountId: string, id: string, body: unknown, status = 200) =>
    request(app)
      .patch(`/api/videos/${id}`)
      .set("cookie", await sessionCookie(accountId))
      .send(body as object)
      .expect(status);

  it("makes a video public and private again", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id, { status: "READY", uploadedAt: new Date() });
    expect(video.visibility).toBe("PRIVATE");

    const made = await patch(account.id, video.id, { visibility: "PUBLIC" });
    expect(made.body.data.visibility).toBe("PUBLIC");
    expect((await db.video.findUniqueOrThrow({ where: { id: video.id } })).visibility).toBe(
      "PUBLIC",
    );

    const back = await patch(account.id, video.id, { visibility: "PRIVATE" });
    expect(back.body.data.visibility).toBe("PRIVATE");
  });

  it("rejects an unknown visibility", async () => {
    const account = await createAccount();
    const video = await createVideo(account.id, { status: "READY", uploadedAt: new Date() });
    const res = await patch(account.id, video.id, { visibility: "UNLISTED" }, 400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("answers 404 for another account's video", async () => {
    const owner = await createAccount("owner");
    const other = await createAccount("other");
    const video = await createVideo(owner.id, { status: "READY", uploadedAt: new Date() });

    const res = await patch(other.id, video.id, { visibility: "PUBLIC" }, 404);

    expect(res.body.error.code).toBe("video_not_found");
    expect((await db.video.findUniqueOrThrow({ where: { id: video.id } })).visibility).toBe(
      "PRIVATE",
    );
  });

  it("requires a session", async () => {
    await request(app)
      .patch(`/api/videos/${randomUUID()}`)
      .send({ visibility: "PUBLIC" })
      .expect(401);
  });
});
