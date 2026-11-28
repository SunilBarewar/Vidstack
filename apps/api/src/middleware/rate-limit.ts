import { rateLimit } from "express-rate-limit";
import { env } from "@/config/env";
import { HttpError } from "@/errors";

/**
 * Limits each client to `limit` requests per `RATE_LIMIT_WINDOW_MS`. Over the limit,
 * the error goes through the error handler so it has the standard error shape.
 */
export function createRateLimit(limit: number) {
  return rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new HttpError(429, "Too many requests, please try again later", "rate_limited"));
    },
  });
}
