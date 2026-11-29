import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  DATABASE_URL: z.url(),
  /** Redis holds the queue of videos waiting to be transcoded. */
  REDIS_URL: z.url(),
  /** Comma-separated list of allowed origins. Empty means no cross-origin access. */
  CORS_ORIGINS: z
    .string()
    .default("")
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  /** Number of proxy hops to trust for client IPs (e.g. 1 behind a single load balancer). */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  /** Secret for signing auth tokens. Generate one with `openssl rand -base64 48`. */
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  /** How long a login lasts, in seconds. Defaults to 7 days. */
  AUTH_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(7 * 24 * 60 * 60),
  /** Max login and register attempts per client per window, to slow down password guessing. */
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  S3_REGION: z.string().min(1),
  S3_BUCKET: z.string().min(1),
  AWS_ACCESS_KEY_ID: z.string().min(1),
  AWS_SECRET_ACCESS_KEY: z.string().min(1),
  /** Largest video a user can upload, in bytes. Defaults to 10 GiB. */
  UPLOAD_MAX_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(10 * 1024 ** 3),
  /** How long to wait for in-flight requests on shutdown before forcing exit. */
  SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
});

export type Env = z.infer<typeof envSchema>;

/** Parses and validates an environment. Throws one error listing every problem. */
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

/**
 * The validated environment, parsed once when this module is first imported.
 * Import it wherever a setting is needed instead of passing config around:
 *
 *   import { env } from "@/config/env";
 *   env.PORT;
 */
export const env: Env = parseEnv(process.env);
