import type { Server } from "node:http";
import { connectDatabase, db, disconnectDatabase } from "@vidstack/database";
import { createApp } from "@/app";
import { loadConfig } from "@/config";
import { createLogger } from "@/logger";

const config = (() => {
  try {
    return loadConfig();
  } catch (error) {
    // No logger yet: the log level itself comes from the config.
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
})();
const logger = createLogger(config);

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

let server: Server | undefined;
let shuttingDown = false;

async function start(): Promise<void> {
  // Fail at boot, not on the first request, if the database is unreachable.
  await connectDatabase();

  const app = createApp({
    config,
    logger,
    checkReadiness: async () => {
      await db.$queryRaw`select 1`;
    },
  });

  server = app.listen(config.PORT, config.HOST, () => {
    logger.info({ host: config.HOST, port: config.PORT, env: config.NODE_ENV }, "api listening");
  });

  // Keep idle connections open longer than typical load balancer idle timeouts (60s),
  // so the balancer never reuses a socket the server has already closed.
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}

async function shutdown(exitCode: number): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("shutting down");

  const forceExit = setTimeout(() => {
    logger.error("shutdown timed out, forcing exit");
    process.exit(1);
  }, config.SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();

  try {
    // Stop accepting connections and wait for in-flight requests to finish.
    await new Promise<void>((resolve, reject) => {
      if (!server) return resolve();
      server.close((error) => (error ? reject(error) : resolve()));
      server.closeIdleConnections();
    });
    await disconnectDatabase();
    logger.info("shutdown complete");
  } catch (error) {
    logger.error({ err: error }, "error during shutdown");
    exitCode = 1;
  }

  logger.flush();
  process.exit(exitCode);
}

start().catch((error: unknown) => {
  logger.fatal({ err: error }, "failed to start");
  void shutdown(1);
});
