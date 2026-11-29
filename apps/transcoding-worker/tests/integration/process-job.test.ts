import { execFileSync, spawnSync } from "node:child_process";
import { createReadStream, readdirSync, statSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { db, disconnectDatabase } from "@vidstack/database";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { s3 } from "@/lib/s3";
import { processTranscodeJob } from "@/process-job";
import { WORK_DIR } from "@/utils/constants";

// The whole pipeline on a tiny real clip: the database and ffmpeg are real, S3 is stubbed.
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

const EMAIL = "worker@process-job-test.example";
let dir: string;
let clip: string;

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "process-job-test-"));
  if (!hasFfmpeg) return;
  clip = path.join(dir, "clip.mp4");
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "testsrc=size=1280x720:rate=15:duration=2",
      "-pix_fmt",
      "yuv420p",
      clip,
    ],
    { stdio: "ignore" },
  );
  await db.account.deleteMany({ where: { email: EMAIL } });
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(async () => {
  await db.account.deleteMany({ where: { email: EMAIL } });
  await disconnectDatabase();
  await rm(dir, { recursive: true, force: true });
});

async function createUploadedVideo() {
  const account =
    (await db.account.findUnique({ where: { email: EMAIL } })) ??
    (await db.account.create({ data: { name: "worker", email: EMAIL, password: "not-a-hash" } }));
  const id = randomUUID();
  return db.video.create({
    data: {
      id,
      accountId: account.id,
      title: "clip",
      filename: "clip.mp4",
      mimeType: "video/mp4",
      sizeBytes: BigInt(statSync(clip).size),
      s3Key: `videos/${account.id}/${id}.mp4`,
      uploadId: randomUUID(),
      status: "UPLOADED",
    },
  });
}

/** Serves the clip for the download and records what is uploaded. */
function stubS3() {
  const puts: { Key?: string; ContentType?: string }[] = [];
  vi.spyOn(s3, "send").mockImplementation((async (command: unknown) => {
    if (command instanceof GetObjectCommand) return { Body: createReadStream(clip) };
    if (command instanceof PutObjectCommand) {
      puts.push({ Key: command.input.Key, ContentType: command.input.ContentType });
      return {};
    }
    throw new Error("unexpected S3 command");
  }) as typeof s3.send);
  return puts;
}

/** A stub that must never be called, for checking that nothing touches S3. */
function stubS3Calls() {
  return vi.spyOn(s3, "send").mockImplementation((async () => {
    throw new Error("unexpected S3 call");
  }) as typeof s3.send);
}

const fakeJob = (videoId: string) =>
  ({
    id: `job-${videoId}`,
    data: { videoId },
    updateProgress: vi.fn<() => Promise<void>>(async () => {}),
  }) as never;

const leftoverDirs = (videoId: string) =>
  (() => {
    try {
      return readdirSync(WORK_DIR).filter((name) => name.startsWith(videoId));
    } catch {
      return [];
    }
  })();

describe.skipIf(!hasFfmpeg)("processTranscodeJob (real database and ffmpeg)", () => {
  it("downloads, transcodes, packages for streaming, uploads and marks the video ready, then cleans up", async () => {
    const video = await createUploadedVideo();
    const puts = stubS3();

    await processTranscodeJob(fakeJob(video.id));

    const row = await db.video.findUniqueOrThrow({
      where: { id: video.id },
      include: { renditions: { orderBy: { height: "desc" } } },
    });
    expect(row.status).toBe("READY");
    expect(row.renditions.map((r) => r.height)).toEqual([720, 480, 360]);
    const hlsPrefix = `transcoded/${video.accountId}/${video.id}/hls/`;
    expect(row.renditions.every((r) => r.format === "HLS")).toBe(true);
    expect(row.renditions[0]?.s3Key).toBe(`${hlsPrefix}720p/index.m3u8`);

    // Only the streaming files go to S3: no MP4, and the master playlist is the last file.
    expect(puts.every((p) => p.Key?.startsWith(hlsPrefix))).toBe(true);
    expect(puts.some((p) => p.Key?.endsWith(".mp4"))).toBe(false);
    expect(puts.at(-1)).toEqual({
      Key: `${hlsPrefix}master.m3u8`,
      ContentType: "application/vnd.apple.mpegurl",
    });
    for (const rendition of row.renditions) {
      expect(puts.map((p) => p.Key)).toContain(rendition.s3Key);
    }
    expect(puts.filter((p) => p.Key?.endsWith(".ts")).length).toBeGreaterThanOrEqual(3);
    expect(
      puts.filter((p) => p.Key?.endsWith(".ts")).every((p) => p.ContentType === "video/mp2t"),
    ).toBe(true);
    expect(leftoverDirs(video.id)).toEqual([]);
  });

  it("does nothing, and does not fail, for a video that is already ready", async () => {
    const video = await createUploadedVideo();
    await db.video.update({ where: { id: video.id }, data: { status: "READY" } });
    const send = stubS3Calls();

    await expect(processTranscodeJob(fakeJob(video.id))).resolves.toBeUndefined();

    expect(send).not.toHaveBeenCalled();
    expect(leftoverDirs(video.id)).toEqual([]);
  });

  it("cleans up its files and leaves the video processing when a step fails", async () => {
    const video = await createUploadedVideo();
    vi.spyOn(s3, "send").mockRejectedValue(new Error("S3 is down"));

    await expect(processTranscodeJob(fakeJob(video.id))).rejects.toThrow("S3 is down");

    expect((await db.video.findUniqueOrThrow({ where: { id: video.id } })).status).toBe(
      "PROCESSING",
    );
    expect(leftoverDirs(video.id)).toEqual([]);
  });
});
