import { fileURLToPath } from "node:url";

/**
 * Where each job keeps its working files: the `tmp` folder next to `src`, the same place whether
 * the worker runs from `src` or from the built `dist`. It needs room for the source video and
 * every output, and is git-ignored.
 */
export const WORK_DIR = fileURLToPath(new URL("../../tmp", import.meta.url));

/**
 * A job directory untouched for this long was left behind by a worker that died, so it is deleted
 * when the worker starts. Far longer than any transcode takes.
 */
export const STALE_WORK_DIR_MS = 24 * 60 * 60 * 1000;
