import { randomUUID } from "node:crypto";
import { db, disconnectDatabase, type VideoStatus } from "@vidstack/database";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sweepStuckVideos } from "@/sweeper";

const EMAIL = "worker@sweeper-test.example";
const MIN_AGE = 5 * 60 * 1000;

beforeEach(async () => {
  await db.account.deleteMany({ where: { email: EMAIL } });
});
afterAll(async () => {
  await db.account.deleteMany({ where: { email: EMAIL } });
  await disconnectDatabase();
});

async function createVideo(status: VideoStatus, uploadedMsAgo: number | null = 10 * 60 * 1000) {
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
      uploadedAt: uploadedMsAgo === null ? null : new Date(Date.now() - uploadedMsAgo),
    },
  });
}

type JobState = "waiting" | "active" | "delayed" | "failed" | "completed";

/** A queue holding the given jobs by id, in the given states. */
function fakeQueue(jobs: Record<string, { state: JobState; failedReason?: string }> = {}) {
  return {
    getJob: vi.fn<(id: string) => Promise<unknown>>(async (id) => {
      const job = jobs[id];
      return job ? { getState: async () => job.state, failedReason: job.failedReason } : undefined;
    }),
    add: vi.fn<() => Promise<unknown>>(async () => ({})),
  } as never as Parameters<typeof sweepStuckVideos>[0] & {
    add: ReturnType<typeof vi.fn>;
  };
}

const statusOf = async (id: string) => (await db.video.findUniqueOrThrow({ where: { id } })).status;

describe("sweepStuckVideos", () => {
  it("queues a video that is uploaded but has no job", async () => {
    const video = await createVideo("UPLOADED");
    const queue = fakeQueue();

    const result = await sweepStuckVideos(queue, { minAgeMs: MIN_AGE });

    expect(result).toEqual({ requeued: [video.id], failed: [] });
    // The job id is the video id, so this can't create a second job for the same video.
    expect(queue.add).toHaveBeenCalledExactlyOnceWith(
      "transcode",
      { videoId: video.id },
      { jobId: video.id },
    );
  });

  it("also queues a video stuck in processing with no job", async () => {
    const video = await createVideo("PROCESSING");
    const result = await sweepStuckVideos(fakeQueue(), { minAgeMs: MIN_AGE });
    expect(result.requeued).toEqual([video.id]);
  });

  it("leaves a video that was uploaded a moment ago, so the upload route can add its job", async () => {
    await createVideo("UPLOADED", 30 * 1000);
    const queue = fakeQueue();

    expect(await sweepStuckVideos(queue, { minAgeMs: MIN_AGE })).toEqual({
      requeued: [],
      failed: [],
    });
    expect(queue.getJob).not.toHaveBeenCalled();
  });

  it.each<JobState>(["waiting", "active", "delayed", "completed"])(
    "leaves a video whose job is %s",
    async (state) => {
      const video = await createVideo("UPLOADED");
      const queue = fakeQueue({ [video.id]: { state } });

      expect(await sweepStuckVideos(queue, { minAgeMs: MIN_AGE })).toEqual({
        requeued: [],
        failed: [],
      });
      expect(queue.add).not.toHaveBeenCalled();
      expect(await statusOf(video.id)).toBe("UPLOADED");
    },
  );

  it("marks a video failed when its job failed for good but the video was never marked", async () => {
    const video = await createVideo("PROCESSING");
    const queue = fakeQueue({ [video.id]: { state: "failed", failedReason: "ffmpeg crashed" } });

    const result = await sweepStuckVideos(queue, { minAgeMs: MIN_AGE });

    expect(result).toEqual({ requeued: [], failed: [video.id] });
    expect(queue.add).not.toHaveBeenCalled();
    expect(await db.video.findUniqueOrThrow({ where: { id: video.id } })).toMatchObject({
      status: "FAILED",
      failureReason: "ffmpeg crashed",
    });
  });

  it.each<VideoStatus>(["UPLOADING", "READY", "FAILED", "ABORTED"])(
    "ignores a %s video",
    async (status) => {
      await createVideo(status);
      const queue = fakeQueue();
      await sweepStuckVideos(queue, { minAgeMs: MIN_AGE });
      expect(queue.getJob).not.toHaveBeenCalled();
    },
  );
});
