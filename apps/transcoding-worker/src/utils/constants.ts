import { fileURLToPath } from "node:url";

/**
 * Where each job keeps its working files: the `tmp` folder next to `src`, the same place whether
 * the worker runs from `src` or from the built `dist`. It needs room for the source video and
 * every output, and is git-ignored.
 */
export const WORK_DIR = fileURLToPath(new URL("../../tmp", import.meta.url));
