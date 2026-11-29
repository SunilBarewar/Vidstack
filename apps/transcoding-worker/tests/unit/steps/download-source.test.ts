import { readFile, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { GetObjectCommand, NoSuchKey } from "@aws-sdk/client-s3";
import { UnrecoverableError } from "bullmq";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { s3 } from "@/lib/s3";
import { downloadSource } from "@/steps/download-source";

let workDir: string;
beforeEach(async () => {
  workDir = await mkdtemp(path.join(os.tmpdir(), "download-test-"));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(workDir, { recursive: true, force: true });
});

/** `send` is overloaded per command, so the stub can't match its type exactly. */
function stubS3(respond: () => unknown) {
  return vi.spyOn(s3, "send").mockImplementation((async () => respond()) as typeof s3.send);
}

const video = (sizeBytes: bigint, s3Key = "videos/acc/vid.MP4") => ({ s3Key, sizeBytes });

describe("downloadSource", () => {
  it("streams the object to a file and returns its path", async () => {
    const send = stubS3(() => ({
      Body: Readable.from([Buffer.from("hello "), Buffer.from("world")]),
    }));

    const file = await downloadSource(video(11n), workDir);

    expect(file).toBe(path.join(workDir, "source.mp4"));
    expect(await readFile(file, "utf8")).toBe("hello world");
    const command = send.mock.calls[0]?.[0];
    expect(command).toBeInstanceOf(GetObjectCommand);
    expect(command?.input).toEqual({ Bucket: "vidstack-test", Key: "videos/acc/vid.MP4" });
  });

  it("drops an extension that isn't short and plain", async () => {
    stubS3(() => ({ Body: Readable.from([Buffer.from("x")]) }));
    const file = await downloadSource(video(1n, "videos/acc/vid.not-an-extension!"), workDir);
    expect(path.basename(file)).toBe("source");
  });

  it("throws, so the job retries, when the file is shorter than expected", async () => {
    stubS3(() => ({ Body: Readable.from([Buffer.from("hello")]) }));
    const error = await downloadSource(video(11n), workDir).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(UnrecoverableError);
    expect((error as Error).message).toContain("downloaded 5 bytes");
  });

  it("fails for good when the object is missing from S3", async () => {
    vi.spyOn(s3, "send").mockRejectedValue(new NoSuchKey({ message: "gone", $metadata: {} }));
    await expect(downloadSource(video(1n), workDir)).rejects.toBeInstanceOf(UnrecoverableError);
  });

  it("lets other S3 errors through so the job retries", async () => {
    vi.spyOn(s3, "send").mockRejectedValue(new Error("network down"));
    const error = await downloadSource(video(1n), workDir).catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(UnrecoverableError);
    expect((error as Error).message).toBe("network down");
  });

  it("throws when S3 returns no readable body", async () => {
    stubS3(() => ({}));
    await expect(downloadSource(video(1n), workDir)).rejects.toThrow("no readable body");
  });
});
