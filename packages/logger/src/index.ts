import { pino, type Logger } from "pino";

export type { Logger };

export interface CreateLoggerOptions {
  level: "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";
  /** Human-readable output for local development. Leave off for JSON lines. */
  pretty?: boolean;
  /** Log paths whose values are replaced with "[redacted]", e.g. "req.headers.cookie". */
  redact?: string[];
}

export function createLogger({ level, pretty = false, redact }: CreateLoggerOptions): Logger {
  return pino({
    level,
    ...(redact && { redact: { paths: redact, censor: "[redacted]" } }),
    ...(pretty && {
      transport: { target: "pino-pretty", options: { translateTime: "SYS:HH:MM:ss" } },
    }),
  });
}
