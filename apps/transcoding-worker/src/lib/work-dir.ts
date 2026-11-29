import { mkdir, mkdtemp, readdir, rm, stat } from "node:fs/promises";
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

/**
 * Deletes job directories in `baseDir` that haven't been touched for `maxAgeMs`, and returns their
 * names. A worker that was killed hard (power loss, `kill -9`, out of memory) never runs its
 * cleanup, and each leftover can be many gigabytes.
 *
 * It goes by age, not "delete everything", so a second worker process using the same folder never
 * loses a job that is running right now.
 */
export async function removeStaleWorkDirs(
  baseDir: string,
  maxAgeMs: number,
  now = Date.now(),
): Promise<string[]> {
  let names: string[];
  try {
    names = await readdir(baseDir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }

  const removed: string[] = [];
  for (const name of names) {
    const dir = path.join(baseDir, name);
    const info = await stat(dir).catch(() => undefined);
    if (!info?.isDirectory() || now - info.mtimeMs < maxAgeMs) continue;
    await rm(dir, { recursive: true, force: true });
    removed.push(name);
  }
  return removed;
}
