import { describe, expect, it } from "vitest";
import { parseEnv } from "@/config/env";

const DATABASE_URL = "postgresql://postgres:postgres@localhost:5433/vidstack";

describe("parseEnv", () => {
  it("applies defaults", () => {
    const config = parseEnv({ DATABASE_URL });
    expect(config).toMatchObject({
      NODE_ENV: "development",
      PORT: 3000,
      CORS_ORIGINS: [],
      TRUST_PROXY: 0,
    });
  });

  it("parses numbers and comma-separated origins", () => {
    const config = parseEnv({
      DATABASE_URL,
      PORT: "8080",
      CORS_ORIGINS: "http://a.test, http://b.test,",
    });
    expect(config.PORT).toBe(8080);
    expect(config.CORS_ORIGINS).toEqual(["http://a.test", "http://b.test"]);
  });

  it("reports every invalid variable at once", () => {
    expect(() => parseEnv({ PORT: "not-a-port", NODE_ENV: "staging" })).toThrow(
      /DATABASE_URL[\s\S]*PORT|PORT[\s\S]*DATABASE_URL/,
    );
  });
});
