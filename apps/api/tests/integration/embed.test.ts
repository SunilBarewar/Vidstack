import { randomUUID } from "node:crypto";
import { db, disconnectDatabase } from "@vidstack/database";
import { pino } from "pino";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "@/app";
import { verifyPlaybackToken } from "@/lib/playback-token";
import { signToken } from "@/utils/auth/token";

const app = createApp({
  logger: pino({ level: "silent" }),
  checkReadiness: async () => {},
});

const EMAIL_DOMAIN = "@embed-test.example";

async function deleteTestAccounts() {
  await db.account.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } });
}

async function createAccount(name = "ada", embedDomains: string[] = []) {
  return db.account.create({
    data: { name, email: `${name}${EMAIL_DOMAIN}`, password: "not-a-real-hash", embedDomains },
  });
}

/** A ready video with one 720p streaming size. */
async function createReadyVideo(
  accountId: string,
  overrides: { visibility?: "PRIVATE" | "PUBLIC"; status?: "READY" | "PROCESSING" } = {},
) {
  const id = randomUUID();
  const video = await db.video.create({
    data: {
      id,
      accountId,
      title: "clip",
      filename: "clip.mp4",
      mimeType: "video/mp4",
      sizeBytes: 1024n,
      s3Key: `videos/${accountId}/${id}.mp4`,
      uploadId: `upload-${id}`,
      status: overrides.status ?? "READY",
      visibility: overrides.visibility ?? "PUBLIC",
      uploadedAt: new Date(),
    },
  });
  await db.videoRendition.create({
    data: {
      videoId: id,
      format: "HLS",
      height: 720,
      width: 1280,
      s3Key: `transcoded/${accountId}/${id}/hls/720p/index.m3u8`,
      sizeBytes: 1000n,
      durationSeconds: 5,
    },
  });
  return video;
}

beforeEach(deleteTestAccounts);
afterAll(async () => {
  await deleteTestAccounts();
  await disconnectDatabase();
});

describe("GET /api/embed/:id/playback (Postgres)", () => {
  const embed = (id: string, query = "", status = 200) =>
    request(app).get(`/api/embed/${id}/playback${query}`).expect(status);
  const parentQuery = (parent: string) => `?parent=${encodeURIComponent(parent)}`;

  it("lets an allowed website play a public video, without signing in", async () => {
    const account = await createAccount("ada", ["example.com", "*.shop.test"]);
    const video = await createReadyVideo(account.id);

    const direct = await embed(video.id, parentQuery("https://example.com"));
    const sub = await embed(video.id, parentQuery("https://www.shop.test"));

    for (const res of [direct, sub]) {
      const url = new URL(res.body.data.hlsUrl, "http://localhost");
      expect(url.pathname).toBe(`/api/hls/${video.id}/master.m3u8`);
      expect(await verifyPlaybackToken(url.searchParams.get("token") ?? "")).toBe(video.id);
    }
    expect(sub.body.data.title).toBe("clip");
  });

  it("lets the player be opened on its own, with no website to check", async () => {
    const account = await createAccount();
    const video = await createReadyVideo(account.id);
    const res = await embed(video.id);
    expect(res.body.data.hlsUrl).toContain(`/api/hls/${video.id}/master.m3u8?token=`);
  });

  it("refuses a website the owner didn't allow, and a framed page with no known website", async () => {
    const account = await createAccount("ada", ["example.com"]);
    const video = await createReadyVideo(account.id);

    const other = await embed(video.id, parentQuery("https://evil.test"), 403);
    const unknown = await embed(video.id, "?parent=", 403);

    expect(other.body.error.code).toBe("embed_not_allowed");
    expect(unknown.body.error.code).toBe("embed_not_allowed");
  });

  it("refuses every website when the owner hasn't allowed any", async () => {
    const account = await createAccount();
    const video = await createReadyVideo(account.id);
    const res = await embed(video.id, parentQuery("https://example.com"), 403);
    expect(res.body.error.code).toBe("embed_not_allowed");
  });

  it("treats a private video, a missing one and a cancelled one as not found", async () => {
    const account = await createAccount("ada", ["example.com"]);
    const priv = await createReadyVideo(account.id, { visibility: "PRIVATE" });

    const res = await embed(priv.id, parentQuery("https://example.com"), 404);

    expect(res.body.error.code).toBe("video_not_found");
    await embed(randomUUID(), parentQuery("https://example.com"), 404);
  });

  it("says a public video that isn't ready yet isn't ready", async () => {
    const account = await createAccount("ada", ["example.com"]);
    const video = await createReadyVideo(account.id, { status: "PROCESSING" });
    const res = await embed(video.id, parentQuery("https://example.com"), 409);
    expect(res.body.error.code).toBe("video_not_ready");
  });
});

describe("/api/account/embed-domains (Postgres)", () => {
  const cookie = async (accountId: string) => `vidstack_session=${await signToken(accountId)}`;
  const save = async (accountId: string, body: unknown, status = 200) =>
    request(app)
      .put("/api/account/embed-domains")
      .set("cookie", await cookie(accountId))
      .send(body as object)
      .expect(status);

  it("starts empty, then saves a cleaned-up list without duplicates", async () => {
    const account = await createAccount();

    const first = await request(app)
      .get("/api/account/embed-domains")
      .set("cookie", await cookie(account.id))
      .expect(200);
    expect(first.body.data.domains).toEqual([]);

    const res = await save(account.id, {
      domains: ["https://Example.com/page", "example.com", "*.shop.test"],
    });

    expect(res.body.data.domains).toEqual(["example.com", "*.shop.test"]);
    const stored = await db.account.findUniqueOrThrow({ where: { id: account.id } });
    expect(stored.embedDomains).toEqual(["example.com", "*.shop.test"]);
  });

  it("can be cleared", async () => {
    const account = await createAccount("ada", ["example.com"]);
    const res = await save(account.id, { domains: [] });
    expect(res.body.data.domains).toEqual([]);
  });

  it("rejects something that isn't a website, and saves nothing", async () => {
    const account = await createAccount("ada", ["example.com"]);

    const res = await save(account.id, { domains: ["fine.com", "not a site"] }, 400);

    expect(res.body.error.code).toBe("validation_error");
    const stored = await db.account.findUniqueOrThrow({ where: { id: account.id } });
    expect(stored.embedDomains).toEqual(["example.com"]);
  });

  it("only changes the signed-in account's list", async () => {
    const mine = await createAccount("mine");
    const theirs = await createAccount("theirs", ["theirs.test"]);
    await save(mine.id, { domains: ["mine.test"] });
    const stored = await db.account.findUniqueOrThrow({ where: { id: theirs.id } });
    expect(stored.embedDomains).toEqual(["theirs.test"]);
  });

  it("requires a session", async () => {
    await request(app).get("/api/account/embed-domains").expect(401);
    await request(app).put("/api/account/embed-domains").send({ domains: [] }).expect(401);
  });
});
