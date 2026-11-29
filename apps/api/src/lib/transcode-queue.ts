import {
  createRedisConnection,
  createTranscodeQueue,
  enqueueTranscode as addToQueue,
  type RedisConnection,
  type TranscodeQueue,
} from "@vidstack/queue";
import { env } from "@/config/env";
import { logger } from "@/lib/logger";

let connection: RedisConnection | undefined;
let queue: TranscodeQueue | undefined;

/** Opens Redis on first use, so importing this module never connects (tests, scripts). */
function getQueue(): TranscodeQueue {
  if (!queue) {
    connection = createRedisConnection(env.REDIS_URL);
    // Without listeners, a dropped Redis connection would crash the process.
    connection.on("error", (error) => logger.error({ err: error }, "redis error"));

    queue = createTranscodeQueue(connection);

    queue.on("error", (error) => logger.error({ err: error }, "transcode queue error"));
  }
  return queue;
}

/** Adds an uploaded video to the queue of videos waiting to be transcoded. */
export async function enqueueTranscode(videoId: string): Promise<void> {
  await addToQueue(getQueue(), videoId);
}

/** Closes the Redis connection, if one was opened. Call on shutdown. */
export async function closeTranscodeQueue(): Promise<void> {
  const openQueue = queue;
  const openConnection = connection;
  queue = undefined;
  connection = undefined;
  await openQueue?.close();
  await openConnection?.quit();
}
