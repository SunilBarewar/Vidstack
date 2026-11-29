import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { WaitingError } from "bullmq";
import { db, disconnectDatabase } from "@vidstack/database";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { requestShutdown } from "@/lib/shutdown";
import { s3 } from "@/lib/s3";
import { processTranscodeJob } from "@/process-job";
import { WORK_DIR } from "@/utils/constants";

// The shutdown signal is one per process, so this lives in its own file: once it is aborted it
// stays aborted for every test in the file.
const EMAIL = "worker@process-job-shutdown-test.example";

beforeAll(async () => {
  await db.account.deleteMany({ where: { email: EMAIL } });
});
afterAll(async () => {
  await db.account.deleteMany({ where: { email: EMAIL } });
  await disconnectDatabase();
});

describe("processTranscodeJob when the worker is shutting down", () => {
  it("puts the job back in the queue without failing the video, and cleans up", async () => {
    const account = await db.account.create({
      data: { name: "worker", email: EMAIL, password: "not-a-hash" },
    });
    const id = randomUUID();
    const video = await db.video.create({
      data: {
        id,
        accountId: account.id,
        title: "clip",
        filename: "clip.mp4",
        mimeType: "video/mp4",
        sizeBytes: 10n,
        s3Key: `videos/${account.id}/${id}.mp4`,
        uploadId: randomUUID(),
        status: "UPLOADED",
      },
    });
    // The download never gets a body, as when the connection is cut during shutdown.
    vi.spyOn(s3, "send").mockResolvedValue({} as never);
    const moveToWait = vi.fn<(token: string) => Promise<number>>(async () => 0);
    const job = {
      id: "job-1",
      data: { videoId: id },
      moveToWait,
      updateProgress: vi.fn<() => void>(),
    };

    requestShutdown();

    await expect(processTranscodeJob(job as never, "token-1")).rejects.toBeInstanceOf(WaitingError);
    expect(moveToWait).toHaveBeenCalledExactlyOnceWith("token-1");
    // Still PROCESSING, so the next worker can resume it; it is not marked failed.
    expect((await db.video.findUniqueOrThrow({ where: { id: video.id } })).status).toBe(
      "PROCESSING",
    );
    const leftovers = readdirSync(WORK_DIR).filter((name) => name.startsWith(id));
    expect(leftovers).toEqual([]);
  });
});
