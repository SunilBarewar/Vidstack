import { mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";

/** Creates a fresh directory for one job's files, so concurrent or repeated jobs never collide. */
export async function createWorkDir(baseDir: string, videoId: string): Promise<string> {
  await mkdir(baseDir, { recursive: true });
  return mkdtemp(path.join(baseDir, `${videoId}-`));
}

/** Deletes a job's directory and everything in it. Succeeds if it is already gone. */
export async function removeWorkDir(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true });
}
