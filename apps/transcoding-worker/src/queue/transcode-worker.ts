import { Worker } from "bullmq";
import { TRANSCODE_QUEUE, type RedisConnection, type TranscodeJobData } from "@vidstack/queue";
import { processTranscodeJob } from "@/jobs/transcode";
import { logger } from "@/utils/logger";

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

  worker.on("failed", (job, error) =>
    logger.error({ err: error, jobId: job?.id, attemptsMade: job?.attemptsMade }, "job failed"),
  );

  // Redis connection trouble and the like. Without a listener, Node would crash on it.
  worker.on("error", (error) => logger.error({ err: error }, "worker error"));

  return worker;
}
