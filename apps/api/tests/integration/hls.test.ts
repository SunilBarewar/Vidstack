import { randomUUID } from "node:crypto";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { db, disconnectDatabase } from "@vidstack/database";
import { pino } from "pino";
import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "@/app";
import { signPlaybackToken } from "@/lib/playback-token";
import { s3 } from "@/lib/s3";

const app = createApp({
  logger: pino({ level: "silent" }),
  checkReadiness: async () => {},
});

const EMAIL_DOMAIN = "@hls-test.example";

async function deleteTestAccounts() {
  await db.account.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } });
}

const MASTER = [
  "#EXTM3U",
  "#EXT-X-STREAM-INF:BANDWIDTH=2928000,RESOLUTION=1280x720",
  "720p/index.m3u8",
  "#EXT-X-STREAM-INF:BANDWIDTH=928000,RESOLUTION=640x360",
  "360p/index.m3u8",
  "",
].join("\n");

const VARIANT = [
  "#EXTM3U",
  "#EXT-X-PLAYLIST-TYPE:VOD",
  "#EXTINF:6.000000,",
  "segment_00000.ts",
  "#EXTINF:2.000000,",
  "segment_00001.ts",
  "#EXT-X-ENDLIST",
  "",
].join("\n");

/** A video with HLS sizes 720 and 360. */
async function createVideo(status: "READY" | "PROCESSING" = "READY") {
  const account = await db.account.create({
    data: { name: "ada", email: `ada-${randomUUID()}${EMAIL_DOMAIN}`, password: "not-a-hash" },
  });
  const id = randomUUID();
  const video = await db.video.create({
    data: {
      id,
      accountId: account.id,
      title: "clip",
      filename: "clip.mp4",
      mimeType: "video/mp4",
      sizeBytes: 1024n,
      s3Key: `videos/${account.id}/${id}.mp4`,
      uploadId: `upload-${id}`,
      status,
      uploadedAt: new Date(),
    },
  });
  for (const height of [720, 360]) {
    await db.videoRendition.create({
      data: {
        videoId: id,
        format: "HLS",
        height,
        width: height * 2,
        s3Key: `transcoded/${account.id}/${id}/hls/${height}p/index.m3u8`,
        sizeBytes: 1000n,
        durationSeconds: 8,
      },
    });
  }
  return video;
}

/** Serves playlists from "S3" and returns the keys that were read. */
function stubS3(files: Record<string, string> = {}) {
  return vi.spyOn(s3, "send").mockImplementation((async (command: unknown) => {
    if (!(command instanceof GetObjectCommand)) throw new Error("unexpected S3 command");
    const text = files[command.input.Key!];
    if (text === undefined) {
      const { NoSuchKey } = await import("@aws-sdk/client-s3");
      throw new NoSuchKey({ message: "missing", $metadata: {} });
    }
    return { Body: { transformToString: async () => text } };
  }) as typeof s3.send);
}

const prefix = (v: { accountId: string; id: string }) => `transcoded/${v.accountId}/${v.id}/hls`;

beforeEach(deleteTestAccounts);
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(async () => {
  await deleteTestAccounts();
  await disconnectDatabase();
});

describe("GET /api/hls/:id/master.m3u8 (Postgres)", () => {
  it("serves the master playlist with each size pointing at our own playlist route", async () => {
    const video = await createVideo();
    const send = stubS3({ [`${prefix(video)}/master.m3u8`]: MASTER });
    const token = await signPlaybackToken(video.id);

    const res = await request(app)
      .get(`/api/hls/${video.id}/master.m3u8?token=${token}`)
      .expect(200);

    expect(res.headers["content-type"]).toContain("application/vnd.apple.mpegurl");
    expect(res.headers["cache-control"]).toBe("private, no-store");
    // Relative to the master playlist's own address, so it resolves to our playlist route.
    expect(res.text).toContain(`\n720p/index.m3u8?token=${token}\n`);
    expect(res.text).toContain(`\n360p/index.m3u8?token=${token}\n`);
    expect(res.text).toContain("#EXT-X-STREAM-INF:BANDWIDTH=2928000,RESOLUTION=1280x720");
    // It read this video's own playlist and nothing else.
    expect(send.mock.calls.map(([c]) => (c as GetObjectCommand).input.Key)).toEqual([
      `${prefix(video)}/master.m3u8`,
    ]);
  });

  it("refuses a missing or garbage token and reads nothing", async () => {
    const video = await createVideo();
    const send = stubS3({ [`${prefix(video)}/master.m3u8`]: MASTER });

    await request(app).get(`/api/hls/${video.id}/master.m3u8`).expect(400);
    await request(app).get(`/api/hls/${video.id}/master.m3u8?token=nope`).expect(401);

    expect(send).not.toHaveBeenCalled();
  });

  it("refuses a token made for a different video", async () => {
    const video = await createVideo();
    const other = await createVideo();
    const send = stubS3({ [`${prefix(video)}/master.m3u8`]: MASTER });

    const res = await request(app)
      .get(`/api/hls/${video.id}/master.m3u8?token=${await signPlaybackToken(other.id)}`)
      .expect(401);

    expect(res.body.error.code).toBe("invalid_playback");
    expect(send).not.toHaveBeenCalled();
  });

  it("answers 404 for a video that isn't ready, one that doesn't exist, and a missing file", async () => {
    const processing = await createVideo("PROCESSING");
    const noFile = await createVideo();
    const ghost = randomUUID();
    stubS3();

    await request(app)
      .get(`/api/hls/${processing.id}/master.m3u8?token=${await signPlaybackToken(processing.id)}`)
      .expect(404);
    await request(app)
      .get(`/api/hls/${ghost}/master.m3u8?token=${await signPlaybackToken(ghost)}`)
      .expect(404);
    await request(app)
      .get(`/api/hls/${noFile.id}/master.m3u8?token=${await signPlaybackToken(noFile.id)}`)
      .expect(404);
  });
});

describe("GET /api/hls/:id/:variant/index.m3u8 (Postgres)", () => {
  it("serves the size's playlist with each segment as a temporary link straight to S3", async () => {
    const video = await createVideo();
    const send = stubS3({ [`${prefix(video)}/720p/index.m3u8`]: VARIANT });
    const token = await signPlaybackToken(video.id);

    const res = await request(app)
      .get(`/api/hls/${video.id}/720p/index.m3u8?token=${token}`)
      .expect(200);

    expect(res.headers["content-type"]).toContain("application/vnd.apple.mpegurl");
    const links = res.text.split("\n").filter((line) => line.startsWith("http"));
    expect(links).toHaveLength(2);
    const first = new URL(links[0]!);
    expect(first.pathname).toBe(`/${prefix(video)}/720p/segment_00000.ts`);
    expect(first.searchParams.get("X-Amz-Signature")).toBeTruthy();
    // Long enough to watch a whole film, not just the first hour.
    expect(first.searchParams.get("X-Amz-Expires")).toBe(String(6 * 60 * 60));
    expect(first.searchParams.get("response-content-type")).toBe("video/mp2t");
    expect(res.text).toContain("#EXT-X-ENDLIST");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("refuses a bad token without reading anything", async () => {
    const video = await createVideo();
    const send = stubS3({ [`${prefix(video)}/720p/index.m3u8`]: VARIANT });

    await request(app).get(`/api/hls/${video.id}/720p/index.m3u8?token=nope`).expect(401);

    expect(send).not.toHaveBeenCalled();
  });

  it.each(["1080p", "999p", "720", "abc", "720p%2F..", "..%2F720p"])(
    "answers 404 (or 400) for a size that wasn't made or isn't a size: %s",
    async (variant) => {
      const video = await createVideo();
      const send = stubS3({ [`${prefix(video)}/720p/index.m3u8`]: VARIANT });
      const token = await signPlaybackToken(video.id);

      const res = await request(app).get(
        `/api/hls/${video.id}/${variant}/index.m3u8?token=${token}`,
      );

      expect([400, 404]).toContain(res.status);
      expect(send).not.toHaveBeenCalled();
    },
  );

  it("won't serve a playlist that lists files the worker never writes", async () => {
    const video = await createVideo();
    stubS3({
      [`${prefix(video)}/720p/index.m3u8`]: "#EXTM3U\nhttps://evil.test/x.ts\n#EXT-X-ENDLIST\n",
    });
    const token = await signPlaybackToken(video.id);

    await request(app).get(`/api/hls/${video.id}/720p/index.m3u8?token=${token}`).expect(500);
  });
});
