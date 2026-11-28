import { onTestFinished } from "vitest";
import { env, type Env } from "@/config/env";

/** Overrides `env` settings for the current test only. They are restored when it finishes. */
export function setEnv(overrides: Partial<Env>): void {
  const original = { ...env };
  Object.assign(env, overrides);
  onTestFinished(() => {
    Object.assign(env, original);
  });
}
