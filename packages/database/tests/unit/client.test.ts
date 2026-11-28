import { afterEach, describe, expect, it, vi } from "vitest";
import { db, disconnectDatabase } from "../../src/client.js";

describe("db", () => {
  afterEach(async () => {
    await disconnectDatabase();
  });

  it("can be imported without DATABASE_URL", () => {
    vi.stubEnv("DATABASE_URL", "");
    expect(db).toBeDefined();
  });

  it("throws a clear error on first use when DATABASE_URL is missing", () => {
    vi.stubEnv("DATABASE_URL", "");
    expect(() => db.$queryRaw).toThrow(/DATABASE_URL is not set/);
  });
});
