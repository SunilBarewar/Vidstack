import { randomUUID } from "node:crypto";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { env } from "@/config/env";
import type { Logger } from "@vidstack/logger";
import { errorHandler, notFound } from "@/middleware/error-handler";
import { createRateLimit } from "@/middleware/rate-limit";
import { accountRouter } from "@/routes/account";
import { authRouter } from "@/routes/auth";
import { embedRouter } from "@/routes/embed";
import { hlsRouter } from "@/routes/hls";
import { healthRouter, type ReadinessCheck } from "@/routes/health";
import { uploadsRouter } from "@/routes/uploads";
import { videosRouter } from "@/routes/videos";

export interface AppDependencies {
  logger: Logger;
  checkReadiness: ReadinessCheck;
}

const REQUEST_ID_HEADER = "x-request-id";

/** Every route is served under this prefix, e.g. `/api/auth/login`. */
export const API_PREFIX = "/api";

export function createApp({ logger, checkReadiness }: AppDependencies): Express {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY);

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
      autoLogging: { ignore: (req) => req.url?.startsWith(`${API_PREFIX}/health`) ?? false },
    }),
  );

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));

  // Health checks sit before the rate limiter so probes are never throttled.
  app.use(`${API_PREFIX}/health`, healthRouter(checkReadiness));

  app.use(createRateLimit(env.RATE_LIMIT_MAX));
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.use(`${API_PREFIX}/auth`, authRouter());
  app.use(`${API_PREFIX}/account`, accountRouter());
  app.use(`${API_PREFIX}/embed`, embedRouter());
  app.use(`${API_PREFIX}/hls`, hlsRouter());
  app.use(`${API_PREFIX}/uploads`, uploadsRouter());
  app.use(`${API_PREFIX}/videos`, videosRouter());

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
