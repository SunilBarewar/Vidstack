import { randomUUID } from "node:crypto";
import cors from "cors";
import express, { type Express } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import type { Config } from "@/config";
import type { Logger } from "@/logger";
import { errorHandler, notFound } from "@/middleware/error-handler";
import { healthRouter, type ReadinessCheck } from "@/routes/health";

export interface AppDependencies {
  config: Pick<Config, "CORS_ORIGINS" | "TRUST_PROXY" | "RATE_LIMIT_WINDOW_MS" | "RATE_LIMIT_MAX">;
  logger: Logger;
  checkReadiness: ReadinessCheck;
}

const REQUEST_ID_HEADER = "x-request-id";

export function createApp({ config, logger, checkReadiness }: AppDependencies): Express {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", config.TRUST_PROXY);

  app.use(
    pinoHttp({
      logger,
      // Reuse an upstream request id (from a load balancer or gateway) or create one.
      genReqId: (req, res) => {
        const incoming = req.headers[REQUEST_ID_HEADER];
        const id = typeof incoming === "string" && incoming.length <= 128 ? incoming : randomUUID();
        res.setHeader(REQUEST_ID_HEADER, id);
        return id;
      },
      customLogLevel: (_req, res, error) =>
        error || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
      // Log what's useful for debugging, not every header.
      serializers: {
        req: (req: { id: unknown; method: string; url: string; remoteAddress?: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url,
          remoteAddress: req.remoteAddress,
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
      // Health checks are polled constantly; keep them out of the logs.
      autoLogging: { ignore: (req) => req.url?.startsWith("/health") ?? false },
    }),
  );

  app.use(helmet());
  app.use(cors({ origin: config.CORS_ORIGINS, credentials: true }));

  // Health checks sit before the rate limiter so probes are never throttled.
  app.use("/health", healthRouter(checkReadiness));

  app.use(
    rateLimit({
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      limit: config.RATE_LIMIT_MAX,
      standardHeaders: "draft-8",
      legacyHeaders: false,
    }),
  );
  app.use(express.json({ limit: "1mb" }));

  // Feature routes go here.

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
