import { pino } from "pino";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "@/app";
import { setEnv } from "../../helpers/env";

// These cases are rejected before the database is touched, so no Postgres is needed.
function buildApp() {
  return createApp({
    logger: pino({ level: "silent" }),
    checkReadiness: async () => {},
  });
}

describe("auth validation", () => {
  it("rejects a register request with an invalid email and short password", async () => {
    const res = await request(buildApp())
      .post("/api/auth/register")
      .send({ name: "Ada", email: "not-an-email", password: "short" })
      .expect(400);
    expect(res.body).toMatchObject({
      success: false,
      error: {
        code: "validation_error",
        details: {
          fieldErrors: {
            email: ["Enter a valid email address"],
            password: ["Password must be at least 8 characters"],
          },
        },
      },
    });
  });

  it("rejects a login request without a password", async () => {
    const res = await request(buildApp())
      .post("/api/auth/login")
      .send({ email: "ada@example.com" })
      .expect(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("rate limits login attempts", async () => {
    setEnv({ AUTH_RATE_LIMIT_MAX: 1 });
    const app = buildApp();
    await request(app).post("/api/auth/login").send({}).expect(400);
    await request(app).post("/api/auth/login").send({}).expect(429);
  });
});

describe("auth session", () => {
  it("returns 401 from /me without a cookie", async () => {
    const res = await request(buildApp()).get("/api/auth/me").expect(401);
    expect(res.body.error.code).toBe("unauthenticated");
  });

  it("returns 401 from /me with an invalid cookie", async () => {
    await request(buildApp())
      .get("/api/auth/me")
      .set("cookie", "vidstack_session=forged")
      .expect(401);
  });

  it("clears the cookie on logout", async () => {
    const res = await request(buildApp()).post("/api/auth/logout").expect(200);
    expect(res.body).toEqual({ success: true, message: "Logged out", data: null });
    expect(res.headers["set-cookie"]?.[0]).toMatch(/^vidstack_session=;.*Expires=Thu, 01 Jan 1970/);
  });
});
