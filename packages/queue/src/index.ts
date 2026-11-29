import { Queue, type JobsOptions } from "bullmq";
import { Redis } from "ioredis";

/** Name of the queue that holds videos waiting to be transcoded. */
export const TRANSCODE_QUEUE = "transcode";

export interface TranscodeJobData {
  videoId: string;
}

export type RedisConnection = Redis;

export type TranscodeQueue = Queue<TranscodeJobData>;

/**
 * Opens a Redis connection for BullMQ. Workers need `maxRetriesPerRequest: null`, because
 * they hold blocking commands open and must not give up on them.
 */
export function createRedisConnection(url: string): RedisConnection {
  return new Redis(url, { maxRetriesPerRequest: null });
}

const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 3,
  backoff: { type: "exponential", delay: 10_000 },
  // Keep recent history for debugging, but don't let Redis grow without bound.
  removeOnComplete: { age: 24 * 60 * 60, count: 1_000 },
  removeOnFail: { age: 7 * 24 * 60 * 60 },
};

export function createTranscodeQueue(connection: RedisConnection): TranscodeQueue {
  return new Queue<TranscodeJobData>(TRANSCODE_QUEUE, {
    connection,
    defaultJobOptions: DEFAULT_JOB_OPTIONS,
  });
}

/**
 * Adds a video to the transcode queue. The job id is the video id, so calling this twice
 * for the same video (a retried request, a double click) leaves a single job.
 */
export async function enqueueTranscode(queue: TranscodeQueue, videoId: string): Promise<void> {
  await queue.add("transcode", { videoId }, { jobId: videoId });
}
