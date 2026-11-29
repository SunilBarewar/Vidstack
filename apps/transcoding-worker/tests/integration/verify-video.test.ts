import { randomUUID } from "node:crypto";
import { UnrecoverableError } from "bullmq";
import { db, disconnectDatabase, type VideoStatus } from "@vidstack/database";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { markVideoFailed } from "@/lib/video-status";
import { verifyVideo } from "@/steps/verify-video";

const EMAIL = "worker@verify-video-test.example";

beforeEach(async () => {
  await db.account.deleteMany({ where: { email: EMAIL } });
});
afterAll(async () => {
  await db.account.deleteMany({ where: { email: EMAIL } });
  await disconnectDatabase();
});

async function createVideo(status: VideoStatus) {
  const account =
    (await db.account.findUnique({ where: { email: EMAIL } })) ??
    (await db.account.create({ data: { name: "worker", email: EMAIL, password: "not-a-hash" } }));
  const id = randomUUID();
  return db.video.create({
    data: {
      id,
      accountId: account.id,
      title: "clip",
      filename: "clip.mp4",
      mimeType: "video/mp4",
      sizeBytes: 1024n,
      s3Key: `videos/${account.id}/${id}.mp4`,
      uploadId: randomUUID(),
      status,
    },
  });
}

const stored = (id: string) => db.video.findUniqueOrThrow({ where: { id } });

describe("verifyVideo", () => {
  it("marks an uploaded video as processing and records when it started", async () => {
    const video = await createVideo("UPLOADED");

    const result = await verifyVideo(video.id);

    expect(result).toMatchObject({ id: video.id, status: "PROCESSING" });
    const row = await stored(video.id);
    expect(row.status).toBe("PROCESSING");
    expect(row.processingStartedAt).toBeInstanceOf(Date);
  });

  it("accepts a video that is already processing, as after a crash", async () => {
    const video = await createVideo("PROCESSING");
    await expect(verifyVideo(video.id)).resolves.toMatchObject({ status: "PROCESSING" });
  });

  it("clears an earlier failure reason when it starts again", async () => {
    const video = await createVideo("UPLOADED");
    await db.video.update({ where: { id: video.id }, data: { failureReason: "old" } });
    await verifyVideo(video.id);
    expect((await stored(video.id)).failureReason).toBeNull();
  });

  it("returns null for a video that is already ready, so a duplicate job does nothing", async () => {
    const video = await createVideo("READY");
    await expect(verifyVideo(video.id)).resolves.toBeNull();
    expect((await stored(video.id)).status).toBe("READY");
  });

  it("fails without retrying when the video does not exist", async () => {
    await expect(verifyVideo(randomUUID())).rejects.toBeInstanceOf(UnrecoverableError);
  });

  it.each<VideoStatus>(["UPLOADING", "FAILED", "ABORTED"])(
    "fails without retrying when the video is %s, and leaves it alone",
    async (status) => {
      const video = await createVideo(status);
      await expect(verifyVideo(video.id)).rejects.toBeInstanceOf(UnrecoverableError);
      expect((await stored(video.id)).status).toBe(status);
    },
  );
});

describe("markVideoFailed", () => {
  it("fails a video that is waiting or processing and keeps the reason", async () => {
    const waiting = await createVideo("UPLOADED");
    const processing = await createVideo("PROCESSING");

    await markVideoFailed(waiting.id, "ffmpeg exited with code 1");
    await markVideoFailed(processing.id, "x".repeat(2000));

    expect(await stored(waiting.id)).toMatchObject({
      status: "FAILED",
      failureReason: "ffmpeg exited with code 1",
    });
    expect((await stored(processing.id)).failureReason).toHaveLength(1000);
  });

  it("never overwrites a video that already finished or was cancelled", async () => {
    const ready = await createVideo("READY");
    const aborted = await createVideo("ABORTED");

    await markVideoFailed(ready.id, "duplicate job");
    await markVideoFailed(aborted.id, "duplicate job");

    expect((await stored(ready.id)).status).toBe("READY");
    expect((await stored(aborted.id)).status).toBe("ABORTED");
  });
});
