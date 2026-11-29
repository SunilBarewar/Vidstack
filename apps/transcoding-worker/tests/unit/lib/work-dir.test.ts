import { mkdir, mkdtemp, rm, stat, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorkDir, removeStaleWorkDirs, removeWorkDir } from "@/lib/work-dir";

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

describe("removeStaleWorkDirs", () => {
  const DAY = 24 * 60 * 60 * 1000;

  /** A job directory with a file in it, last touched `ageMs` ago. */
  async function jobDir(name: string, ageMs: number): Promise<string> {
    const dir = path.join(base, name);
    await mkdir(dir);
    await writeFile(path.join(dir, "source.mp4"), "data");
    const when = new Date(Date.now() - ageMs);
    await utimes(dir, when, when);
    return dir;
  }

  it("removes directories older than the limit and keeps newer ones", async () => {
    const old = await jobDir("old-1", 2 * DAY);
    const recent = await jobDir("recent-1", 60 * 1000);

    const removed = await removeStaleWorkDirs(base, DAY);

    expect(removed).toEqual(["old-1"]);
    await expect(stat(old)).rejects.toMatchObject({ code: "ENOENT" });
    expect((await stat(recent)).isDirectory()).toBe(true);
  });

  it("leaves stray files alone", async () => {
    const file = path.join(base, "notes.txt");
    await writeFile(file, "x");
    const when = new Date(Date.now() - 2 * DAY);
    await utimes(file, when, when);

    expect(await removeStaleWorkDirs(base, DAY)).toEqual([]);
    expect((await stat(file)).isFile()).toBe(true);
  });

  it("does nothing when the folder doesn't exist yet", async () => {
    expect(await removeStaleWorkDirs(path.join(base, "missing"), DAY)).toEqual([]);
  });
});
