import { createLogger, type Logger } from "@vidstack/logger";
import { env } from "@/config/env";

export const logger: Logger = createLogger({
  level: env.LOG_LEVEL,
  pretty: env.NODE_ENV === "development",
});
