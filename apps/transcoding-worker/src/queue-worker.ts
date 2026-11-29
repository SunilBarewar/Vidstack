import { UnrecoverableError, Worker, type Job } from "bullmq";
import { TRANSCODE_QUEUE, type RedisConnection, type TranscodeJobData } from "@vidstack/queue";
import { markVideoFailed } from "@/lib/video-status";
import { processTranscodeJob } from "@/process-job";
import { logger } from "@/utils/logger";

/** True when BullMQ won't retry the job: its attempts are used up, or the error was unrecoverable. */
export function isFinalFailure(job: Pick<Job, "attemptsMade" | "opts">, error: Error): boolean {
  return error instanceof UnrecoverableError || job.attemptsMade >= (job.opts.attempts ?? 1);
}

export function createTranscodeWorker(
  connection: RedisConnection,
  concurrency: number,
): Worker<TranscodeJobData> {
  const worker = new Worker<TranscodeJobData>(TRANSCODE_QUEUE, processTranscodeJob, {
    connection,
    concurrency,
  });

  worker.on("active", (job) => logger.info({ jobId: job.id }, "job started"));

  worker.on("completed", (job) => logger.info({ jobId: job.id }, "job completed"));

  worker.on("failed", async (job, error) => {
    logger.error({ err: error, jobId: job?.id, attemptsMade: job?.attemptsMade }, "job failed");
    if (!job || !isFinalFailure(job, error)) return;
    try {
      await markVideoFailed(job.data.videoId, error.message);
    } catch (markError) {
      logger.error({ err: markError, videoId: job.data.videoId }, "failed to mark video failed");
    }
  });

  // Redis connection trouble and the like. Without a listener, Node would crash on it.
  worker.on("error", (error) => logger.error({ err: error }, "worker error"));

  return worker;
}
