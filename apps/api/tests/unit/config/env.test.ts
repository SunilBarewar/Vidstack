import { describe, expect, it } from "vitest";
import { parseEnv } from "@/config/env";

const DATABASE_URL = "postgresql://postgres:postgres@localhost:5433/vidstack";
const REDIS_URL = "redis://localhost:6380";
const JWT_SECRET = "test-secret-that-is-at-least-32-characters-long";
const S3 = {
  S3_REGION: "us-east-1",
  S3_BUCKET: "vidstack-test",
  AWS_ACCESS_KEY_ID: "test-access-key-id",
  AWS_SECRET_ACCESS_KEY: "test-secret-access-key",
};

describe("parseEnv", () => {
  it("applies defaults", () => {
    const config = parseEnv({ DATABASE_URL, REDIS_URL, JWT_SECRET, ...S3 });
    expect(config).toMatchObject({
      NODE_ENV: "development",
      PORT: 3000,
      CORS_ORIGINS: [],
      TRUST_PROXY: 0,
      AUTH_TOKEN_TTL_SECONDS: 604_800,
      AUTH_RATE_LIMIT_MAX: 10,
    });
  });

  it("rejects a short JWT_SECRET", () => {
    expect(() => parseEnv({ DATABASE_URL, REDIS_URL, ...S3, JWT_SECRET: "too-short" })).toThrow(
      /JWT_SECRET/,
    );
  });

  it("parses numbers and comma-separated origins", () => {
    const config = parseEnv({
      DATABASE_URL,
      REDIS_URL,
      JWT_SECRET,
      ...S3,
      PORT: "8080",
      CORS_ORIGINS: "http://a.test, http://b.test,",
    });
    expect(config.PORT).toBe(8080);
    expect(config.CORS_ORIGINS).toEqual(["http://a.test", "http://b.test"]);
  });

  it("requires the S3 settings and AWS keys", () => {
    expect(() => parseEnv({ DATABASE_URL, REDIS_URL, JWT_SECRET })).toThrow(
      /S3_REGION[\s\S]*S3_BUCKET[\s\S]*AWS_ACCESS_KEY_ID[\s\S]*AWS_SECRET_ACCESS_KEY/,
    );
  });

  it("reports every invalid variable at once", () => {
    expect(() => parseEnv({ PORT: "not-a-port", NODE_ENV: "staging" })).toThrow(
      /DATABASE_URL[\s\S]*PORT|PORT[\s\S]*DATABASE_URL/,
    );
  });
});
