import { db, disconnectDatabase } from "@vidstack/database";
import { pino } from "pino";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "@/app";

const app = createApp({
  logger: pino({ level: "silent" }),
  checkReadiness: async () => {},
});

const EMAIL_DOMAIN = "@auth-test.example";
const credentials = { email: `ada${EMAIL_DOMAIN}`, password: "correct horse battery" };

async function deleteTestAccounts() {
  await db.account.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } });
}

describe("auth routes (Postgres)", () => {
  beforeEach(deleteTestAccounts);

  afterAll(async () => {
    await deleteTestAccounts();
    await disconnectDatabase();
  });

  it("registers, reads the session, logs out and logs back in", async () => {
    const agent = request.agent(app);

    const registered = await agent
      .post("/api/auth/register")
      .send({ name: "Ada", ...credentials, email: `  ADA${EMAIL_DOMAIN} ` })
      .expect(201);
    expect(registered.body.data.account).toMatchObject({ name: "Ada", email: credentials.email });
    expect(registered.body.data.account).not.toHaveProperty("password");
    expect(registered.headers["set-cookie"]?.[0]).toMatch(/HttpOnly/);

    const stored = await db.account.findUniqueOrThrow({ where: { email: credentials.email } });
    expect(stored.password).not.toBe(credentials.password);

    const me = await agent.get("/api/auth/me").expect(200);
    expect(me.body.data.account.id).toBe(registered.body.data.account.id);

    await agent.post("/api/auth/logout").expect(200);
    await agent.get("/api/auth/me").expect(401);

    const loggedIn = await agent.post("/api/auth/login").send(credentials).expect(200);
    expect(loggedIn.body.data.account).not.toHaveProperty("password");
    await agent.get("/api/auth/me").expect(200);
  });

  it("rejects a duplicate email", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({ name: "Ada", ...credentials })
      .expect(201);
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Other", ...credentials })
      .expect(409);
    expect(res.body.error.code).toBe("email_taken");
  });

  it("gives the same error for a wrong password and an unknown email", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({ name: "Ada", ...credentials })
      .expect(201);

    const wrongPassword = await request(app)
      .post("/api/auth/login")
      .send({ ...credentials, password: "wrong password" })
      .expect(401);
    const unknownEmail = await request(app)
      .post("/api/auth/login")
      .send({ ...credentials, email: `nobody${EMAIL_DOMAIN}` })
      .expect(401);

    expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
    expect(wrongPassword.body.error.code).toBe("invalid_credentials");
  });
});
