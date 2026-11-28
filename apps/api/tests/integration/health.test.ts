import { db, disconnectDatabase } from "@vidstack/database";
import { pino } from "pino";
import request from "supertest";
import { afterAll, describe, it } from "vitest";
import { createApp } from "@/app";

describe("GET /health/ready (Postgres)", () => {
  afterAll(async () => {
    await disconnectDatabase();
  });

  it("is ready when the database is reachable", async () => {
    const app = createApp({
      config: {
        CORS_ORIGINS: [],
        TRUST_PROXY: 0,
        RATE_LIMIT_WINDOW_MS: 60_000,
        RATE_LIMIT_MAX: 100,
      },
      logger: pino({ level: "silent" }),
      checkReadiness: async () => {
        await db.$queryRaw`select 1`;
      },
    });

    await request(app).get("/health/ready").expect(200, { status: "ok" });
  });
});
