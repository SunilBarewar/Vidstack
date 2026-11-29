import { connectDatabase, disconnectDatabase } from "@vidstack/database";
import { env } from "@/config/env";
import { logger } from "./utils/logger";

let shuttingDown = false;

async function start(): Promise<void> {
  // Fail at boot, not on the first job, if the database is unreachable.
  await connectDatabase();

  // The queue worker will be started here.
  logger.info({ env: env.NODE_ENV }, "transcoding worker started");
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
    // The queue worker will be closed here, letting the current job finish.
    await disconnectDatabase();
    logger.info("shutdown complete");
  } catch (error) {
    logger.error({ err: error }, "error during shutdown");
    exitCode = 1;
  }

  logger.flush();
  process.exit(exitCode);
}
