import { pino, type Logger } from "pino";
import type { Config } from "@/config";

export type { Logger };

export function createLogger(config: Pick<Config, "NODE_ENV" | "LOG_LEVEL">): Logger {
  return pino({
    level: config.LOG_LEVEL,
    redact: {
      paths: ["req.headers.authorization", "req.headers.cookie", 'res.headers["set-cookie"]'],
      censor: "[redacted]",
    },
    // Human-readable logs locally; JSON lines everywhere else for log aggregation.
    ...(config.NODE_ENV === "development" && {
      transport: { target: "pino-pretty", options: { translateTime: "SYS:HH:MM:ss" } },
    }),
  });
}
