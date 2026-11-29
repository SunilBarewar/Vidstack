import { randomUUID } from "node:crypto";
import { UnrecoverableError } from "bullmq";
import { db, disconnectDatabase, type VideoStatus } from "@vidstack/database";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { finalizeVideo } from "@/steps/finalize-video";
import type { UploadedRendition } from "@/steps/upload-outputs";

const EMAIL = "worker@finalize-video-test.example";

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
      failureReason: "an earlier attempt failed",
    },
  });
}

function rendition(videoId: string, height: number, sizeBytes = 1000): UploadedRendition {
  return {
    height,
    width: Math.round((height * 16) / 9),
    maxVideoKbps: 1000,
    filePath: `/not/used/${height}p.mp4`,
    sizeBytes,
    s3Key: `transcoded/acc/${videoId}/mp4/${height}p.mp4`,
  };
}

const source = { durationSeconds: 12.5 };
const renditionsOf = (videoId: string) =>
  db.videoRendition.findMany({ where: { videoId }, orderBy: { height: "desc" } });

describe("finalizeVideo", () => {
  it("saves every rendition and marks the video ready", async () => {
    const video = await createVideo("PROCESSING");

    await finalizeVideo(video, source, [
      rendition(video.id, 720, 5_000_000_000),
      rendition(video.id, 360),
    ]);

    const row = await db.video.findUniqueOrThrow({ where: { id: video.id } });
    expect(row.status).toBe("READY");
    expect(row.transcodedAt).toBeInstanceOf(Date);
    expect(row.failureReason).toBeNull();

    expect(await renditionsOf(video.id)).toMatchObject([
      {
        format: "MP4",
        height: 720,
        width: 1280,
        s3Key: `transcoded/acc/${video.id}/mp4/720p.mp4`,
        sizeBytes: 5_000_000_000n,
        durationSeconds: 12.5,
      },
      { format: "MP4", height: 360, width: 640, sizeBytes: 1000n },
    ]);
  });

  it("updates the rows instead of adding more when it runs again", async () => {
    const video = await createVideo("PROCESSING");
    await finalizeVideo(video, source, [rendition(video.id, 720, 1000)]);

    // A retry after the video went back to PROCESSING, with a different file size.
    await db.video.update({ where: { id: video.id }, data: { status: "PROCESSING" } });
    await finalizeVideo(video, source, [rendition(video.id, 720, 2000)]);

    const rows = await renditionsOf(video.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.sizeBytes).toBe(2000n);
  });

  it.each<VideoStatus>(["ABORTED", "READY", "FAILED"])(
    "saves nothing and fails for good when the video is %s",
    async (status) => {
      const video = await createVideo(status);

      await expect(finalizeVideo(video, source, [rendition(video.id, 720)])).rejects.toBeInstanceOf(
        UnrecoverableError,
      );

      expect(await renditionsOf(video.id)).toEqual([]);
      expect((await db.video.findUniqueOrThrow({ where: { id: video.id } })).status).toBe(status);
    },
  );

  it("deletes the renditions along with the video", async () => {
    const video = await createVideo("PROCESSING");
    await finalizeVideo(video, source, [rendition(video.id, 720)]);

    await db.video.delete({ where: { id: video.id } });

    expect(await renditionsOf(video.id)).toEqual([]);
  });
});
