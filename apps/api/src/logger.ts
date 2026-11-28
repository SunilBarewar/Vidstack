import { pino, type Logger } from "pino";
import { env } from "@/config/env";

export type { Logger };

export function createLogger(): Logger {
  return pino({
    level: env.LOG_LEVEL,
    redact: {
      paths: ["req.headers.authorization", "req.headers.cookie", 'res.headers["set-cookie"]'],
      censor: "[redacted]",
    },
    // Human-readable logs locally; JSON lines everywhere else for log aggregation.
    ...(env.NODE_ENV === "development" && {
      transport: { target: "pino-pretty", options: { translateTime: "SYS:HH:MM:ss" } },
    }),
  });
}
