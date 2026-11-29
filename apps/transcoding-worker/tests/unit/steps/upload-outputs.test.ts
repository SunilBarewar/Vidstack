import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { s3 } from "@/lib/s3";
import type { TranscodedRendition } from "@/steps/transcode-video";
import { uploadOutputs } from "@/steps/upload-outputs";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "upload-test-"));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

async function rendition(height: number, content: string): Promise<TranscodedRendition> {
  const filePath = path.join(dir, `${height}p.mp4`);
  await writeFile(filePath, content);
  return { height, width: height * 2, maxVideoKbps: 1000, filePath, sizeBytes: content.length };
}

const video = { id: "vid-1", accountId: "acc-1" };

/** `send` is overloaded per command, so the stub can't match its type exactly. */
function stubS3() {
  return vi.spyOn(s3, "send").mockImplementation((async () => ({})) as typeof s3.send);
}

describe("uploadOutputs", () => {
  it("uploads each file under its own key as video/mp4 and returns the keys", async () => {
    const send = stubS3();

    const uploaded = await uploadOutputs(video, [
      await rendition(720, "seven-twenty"),
      await rendition(360, "three-sixty"),
    ]);

    expect(uploaded.map((r) => [r.height, r.s3Key])).toEqual([
      [720, "transcoded/acc-1/vid-1/mp4/720p.mp4"],
      [360, "transcoded/acc-1/vid-1/mp4/360p.mp4"],
    ]);
    // The rest of each rendition's details pass through for the database step.
    expect(uploaded[0]).toMatchObject({ width: 1440, sizeBytes: 12 });

    const commands = send.mock.calls.map(([command]) => command);
    expect(commands).toHaveLength(2);
    for (const command of commands) expect(command).toBeInstanceOf(PutObjectCommand);
    expect(commands[0]?.input).toMatchObject({
      Bucket: "vidstack-test",
      Key: "transcoded/acc-1/vid-1/mp4/720p.mp4",
      ContentType: "video/mp4",
    });
  });

  it("stops and reports the error when an upload fails, without uploading the rest", async () => {
    const send = vi.spyOn(s3, "send").mockRejectedValue(new Error("access denied"));

    await expect(
      uploadOutputs(video, [await rendition(720, "a"), await rendition(360, "b")]),
    ).rejects.toThrow("access denied");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("uploads nothing when there are no renditions", async () => {
    const send = stubS3();
    await expect(uploadOutputs(video, [])).resolves.toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });
});
