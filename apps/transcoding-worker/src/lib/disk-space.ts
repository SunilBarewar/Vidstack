import { statfs } from "node:fs/promises";

/**
 * Disk space a job needs, as a multiple of the source's size: the source itself, plus the
 * renditions made from it (together usually smaller than the source, but a safety margin is cheap
 * compared with a job that fills the disk halfway through).
 */
export const DISK_SPACE_FACTOR = 3;

export function requiredDiskBytes(sourceBytes: bigint | number): number {
  return Number(sourceBytes) * DISK_SPACE_FACTOR;
}

/**
 * Throws if the disk holding `dir` doesn't have `requiredBytes` free. It is a plain error on
 * purpose: space frees up as other jobs finish, so the job's retry may well succeed.
 */
export async function assertDiskSpace(dir: string, requiredBytes: number): Promise<void> {
  const stats = await statfs(dir);
  const freeBytes = stats.bavail * stats.bsize;
  if (freeBytes < requiredBytes) {
    throw new Error(
      `not enough disk space in ${dir}: ${Math.floor(freeBytes / 1024 ** 2)} MiB free, ` +
        `${Math.ceil(requiredBytes / 1024 ** 2)} MiB needed`,
    );
  }
}
