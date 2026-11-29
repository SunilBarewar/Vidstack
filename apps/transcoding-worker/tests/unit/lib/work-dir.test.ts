import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorkDir, removeWorkDir } from "@/lib/work-dir";

let base: string;
beforeEach(async () => {
  base = await mkdtemp(path.join(os.tmpdir(), "work-dir-test-"));
});
afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

describe("createWorkDir", () => {
  it("creates a new directory named after the video, creating the base if needed", async () => {
    const dir = await createWorkDir(path.join(base, "nested", "jobs"), "video-1");
    expect(path.basename(dir)).toMatch(/^video-1-/);
    expect((await stat(dir)).isDirectory()).toBe(true);
  });

  it("gives each call its own directory, even for the same video", async () => {
    const first = await createWorkDir(base, "video-1");
    const second = await createWorkDir(base, "video-1");
    expect(first).not.toBe(second);
  });
});

describe("removeWorkDir", () => {
  it("deletes the directory and its files", async () => {
    const dir = await createWorkDir(base, "video-1");
    await writeFile(path.join(dir, "source.mp4"), "data");
    await removeWorkDir(dir);
    await expect(stat(dir)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("succeeds when the directory is already gone", async () => {
    await expect(removeWorkDir(path.join(base, "missing"))).resolves.toBeUndefined();
  });
});
