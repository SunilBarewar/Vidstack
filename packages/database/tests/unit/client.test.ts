import { afterEach, describe, expect, it, vi } from "vitest";
import { connectDatabase, db, disconnectDatabase } from "../../src/client.js";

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

  it("connectDatabase rejects when the database is unreachable", async () => {
    // Port 1 refuses connections immediately, so no database is needed.
    await expect(
      connectDatabase({ url: "postgresql://nobody@localhost:1/none" }),
    ).rejects.toMatchObject({ code: "ECONNREFUSED" });
  });
});
