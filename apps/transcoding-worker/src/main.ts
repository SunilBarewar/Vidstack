import { connectDatabase, disconnectDatabase } from "@vidstack/database";
import {
  createRedisConnection,
  createTranscodeQueue,
  type RedisConnection,
  type TranscodeQueue,
} from "@vidstack/queue";
import type { Worker } from "bullmq";
import { env } from "@/config/env";
import { requestShutdown } from "@/lib/shutdown";
import { removeStaleWorkDirs } from "@/lib/work-dir";
import { createTranscodeWorker } from "@/queue-worker";
import { startSweeper } from "@/sweeper";
import { STALE_WORK_DIR_MS, WORK_DIR } from "@/utils/constants";
import { logger } from "./utils/logger";

let shuttingDown = false;
let connection: RedisConnection | undefined;
let worker: Worker | undefined;
let queue: TranscodeQueue | undefined;
let stopSweeper: (() => void) | undefined;

async function start(): Promise<void> {
  // Fail at boot, not on the first job, if the database is unreachable.
  await connectDatabase();

  // Free the disk space of jobs a crashed worker never cleaned up after.
  const removed = await removeStaleWorkDirs(WORK_DIR, STALE_WORK_DIR_MS);
  if (removed.length > 0) logger.warn({ removed }, "removed stale work directories");

  // create redis connection
  connection = createRedisConnection(env.REDIS_URL);

  // create worker
  worker = createTranscodeWorker(connection, env.TRANSCODE_CONCURRENCY);

  // Catches videos that ended up without a job, for example when Redis was down at upload time.
  queue = createTranscodeQueue(connection);
  stopSweeper = startSweeper(queue);

  logger.info({ concurrency: env.TRANSCODE_CONCURRENCY }, "transcoding worker started");
}

start().catch((error: unknown) => {
  logger.fatal({ err: error }, "failed to start");
  void shutdown(1);
});

process.on("unhandledRejection", (reason) => {
  logger.fatal({ err: reason }, "unhandled promise rejection");
  void shutdown(1);
});
process.on("uncaughtException", (error) => {
  logger.fatal({ err: error }, "uncaught exception");
  void shutdown(1);
});
process.on("SIGTERM", () => void shutdown(0));
process.on("SIGINT", () => void shutdown(0));

async function shutdown(exitCode: number): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("shutting down");

  const forceExit = setTimeout(() => {
    logger.error("shutdown timed out, forcing exit");
    process.exit(1);
  }, env.SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();

  try {
    // Stop the running job's download, ffmpeg or upload now. It goes back in the queue for the
    // next worker, which is better than racing the shutdown timeout and being killed mid-write.
    requestShutdown();
    stopSweeper?.();
    await worker?.close();
    await queue?.close();
    await connection?.quit();
    await disconnectDatabase();
    logger.info("shutdown complete");
  } catch (error) {
    logger.error({ err: error }, "error during shutdown");
    exitCode = 1;
  }

  logger.flush();
  process.exit(exitCode);
}
