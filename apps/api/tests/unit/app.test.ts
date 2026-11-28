import express from "express";
import { pino } from "pino";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp, type AppDependencies } from "@/app";
import { HttpError } from "@/errors";
import { errorHandler } from "@/middleware/error-handler";
import { setEnv } from "../helpers/env";

function buildApp(overrides: Partial<AppDependencies> = {}) {
  return createApp({
    logger: pino({ level: "silent" }),
    checkReadiness: async () => {},
    ...overrides,
  });
}

describe("health", () => {
  it("reports liveness", async () => {
    await request(buildApp()).get("/api/health/live").expect(200, { status: "ok" });
  });

  it("reports ready when the readiness check passes", async () => {
    await request(buildApp()).get("/api/health/ready").expect(200, { status: "ok" });
  });

  it("returns 503 when the readiness check fails", async () => {
    const app = buildApp({
      checkReadiness: async () => {
        throw new Error("db down");
      },
    });
    await request(app).get("/api/health/ready").expect(503, { status: "unavailable" });
  });

  it("is not rate limited", async () => {
    setEnv({ RATE_LIMIT_MAX: 1 });
    const app = buildApp();
    await request(app).get("/api/health/live").expect(200);
    await request(app).get("/api/health/live").expect(200);
  });
});

describe("request id", () => {
  it("generates one when missing", async () => {
    const res = await request(buildApp()).get("/api/health/live");
    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("reuses the incoming one", async () => {
    const res = await request(buildApp()).get("/api/health/live").set("x-request-id", "abc-123");
    expect(res.headers["x-request-id"]).toBe("abc-123");
  });
});

describe("errors", () => {
  it("returns a JSON 404 for unknown routes", async () => {
    const res = await request(buildApp()).get("/nope").set("x-request-id", "req-1").expect(404);
    expect(res.body).toEqual({
      success: false,
      message: "Route GET /nope not found",
      error: { code: "not_found", requestId: "req-1" },
    });
  });

  it("rejects malformed JSON with a 400", async () => {
    const res = await request(buildApp())
      .post("/anything")
      .set("content-type", "application/json")
      .send("{bad json")
      .expect(400);
    expect(res.body.error.code).toBe("bad_request");
  });

  it("hides internal error details", async () => {
    const app = express();
    app.use(pinoHttp({ logger: pino({ level: "silent" }) }));
    app.get("/boom", () => {
      throw new Error("secret connection string");
    });
    app.use(errorHandler);

    const res = await request(app).get("/boom").expect(500);
    expect(res.body).toMatchObject({
      success: false,
      message: "Internal server error",
      error: { code: "internal_error" },
    });
    expect(JSON.stringify(res.body)).not.toContain("secret");
  });

  it("keeps the message of HttpErrors", async () => {
    const app = express();
    app.use(pinoHttp({ logger: pino({ level: "silent" }) }));
    app.get("/gone", () => {
      throw new HttpError(410, "Video was deleted", "video_deleted");
    });
    app.use(errorHandler);

    const res = await request(app).get("/gone").expect(410);
    expect(res.body).toMatchObject({
      success: false,
      message: "Video was deleted",
      error: { code: "video_deleted" },
    });
  });
});

describe("security", () => {
  it("sets security headers and hides the framework", async () => {
    const res = await request(buildApp()).get("/api/health/live");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("allows configured CORS origins only", async () => {
    setEnv({ CORS_ORIGINS: ["http://allowed.test"] });
    const app = buildApp();
    const allowed = await request(app).get("/api/health/live").set("origin", "http://allowed.test");
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://allowed.test");
    const denied = await request(app).get("/api/health/live").set("origin", "http://evil.test");
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("rate limits API routes", async () => {
    setEnv({ RATE_LIMIT_MAX: 1 });
    const app = buildApp();
    await request(app).get("/anything").expect(404);
    const res = await request(app).get("/anything").expect(429);
    expect(res.body).toMatchObject({ success: false, error: { code: "rate_limited" } });
  });
});
