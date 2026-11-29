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

/** How often the worker looks for videos that got stuck without a job. */
export const SWEEP_INTERVAL_MS = 5 * 60 * 1000;

/**
 * A video must have been uploaded this long ago before the sweeper touches it. That leaves room for
 * the upload route to add the job right after it saves the video, and for a short queue backlog.
 */
export const SWEEP_MIN_AGE_MS = 5 * 60 * 1000;
