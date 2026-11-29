import { db } from "@vidstack/database";
import { enqueueTranscode, type TranscodeQueue } from "@vidstack/queue";
import { markVideoFailed, TRANSCODABLE_STATUSES } from "@/lib/video-status";
import { SWEEP_INTERVAL_MS, SWEEP_MIN_AGE_MS } from "@/utils/constants";
import { logger } from "@/utils/logger";

export interface SweepResult {
  /** Videos that had no job and were added to the queue again. */
  requeued: string[];
  /** Videos whose job had already failed for good but which were never marked FAILED. */
  failed: string[];
}

const PAGE_SIZE = 200;

/**
 * Finds videos that are UPLOADED or PROCESSING but that no job is looking after, and fixes them:
 *
 * - No job at all (the upload route couldn't reach Redis, or Redis lost its data): queue it again.
 * - A job that already failed for good, but the video wasn't marked FAILED (the worker died in
 *   between): mark it FAILED. It is not retried, or a broken video would loop forever.
 *
 * A video whose job is waiting, running or delayed is healthy and left alone. A running job whose
 * worker died is BullMQ's own stalled-job check's business, not this one's.
 */
export async function sweepStuckVideos(
  queue: Pick<TranscodeQueue, "getJob" | "add">,
  { now = Date.now(), minAgeMs = SWEEP_MIN_AGE_MS } = {},
): Promise<SweepResult> {
  const result: SweepResult = { requeued: [], failed: [] };
  const uploadedBefore = new Date(now - minAgeMs);

  // Walk every candidate, oldest first, a page at a time: healthy queued videos must not crowd
  // out stuck ones that come after them.
  let cursor: string | undefined;
  for (;;) {
    const videos = await db.video.findMany({
      where: { status: { in: TRANSCODABLE_STATUSES }, uploadedAt: { lt: uploadedBefore } },
      orderBy: { id: "asc" },
      take: PAGE_SIZE,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      select: { id: true },
    });

    for (const { id } of videos) {
      const job = await queue.getJob(id);
      if (!job) {
        await enqueueTranscode(queue as TranscodeQueue, id);
        result.requeued.push(id);
      } else if ((await job.getState()) === "failed") {
        await markVideoFailed(id, job.failedReason || "the transcode job failed");
        result.failed.push(id);
      }
    }

    if (videos.length < PAGE_SIZE) return result;
    cursor = videos.at(-1)?.id;
  }
}

/** Runs the sweep now and then until the returned function is called. */
export function startSweeper(queue: TranscodeQueue): () => void {
  let running = false;

  const run = async () => {
    // A slow sweep must not overlap the next one.
    if (running) return;
    running = true;
    try {
      const { requeued, failed } = await sweepStuckVideos(queue);
      if (requeued.length > 0 || failed.length > 0) {
        logger.warn({ requeued, failed }, "swept stuck videos");
      }
    } catch (error) {
      logger.error({ err: error }, "sweep failed");
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => void run(), SWEEP_INTERVAL_MS);
  timer.unref();
  void run();
  return () => clearInterval(timer);
}
