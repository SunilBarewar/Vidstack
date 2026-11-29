const controller = new AbortController();

/**
 * Aborted when the worker is shutting down. Long steps (the download, ffmpeg, the upload) watch it
 * so they stop at once instead of running past the shutdown timeout and being killed mid-write.
 */
export const shutdownSignal: AbortSignal = controller.signal;

/** Tells every running step to stop. Calling it again does nothing. */
export function requestShutdown(): void {
  controller.abort(new Error("the worker is shutting down"));
}
