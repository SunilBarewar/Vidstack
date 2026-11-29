import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

/** Reads the position from one line of ffmpeg's `-progress` output, in seconds of video. */
export function parseProgressSeconds(line: string): number | undefined {
  // `out_time_ms` is a historical misnomer for microseconds, so `out_time_us` is used instead.
  const match = /^out_time_us=(\d+)$/.exec(line.trim());
  return match ? Number(match[1]) / 1_000_000 : undefined;
}

export interface RunFfmpegOptions {
  /** Length of the input, used to turn ffmpeg's position into a 0 to 1 fraction. */
  durationSeconds: number;
  /** Called with how far along the encode is, from 0 to 1. */
  onProgress?: (fraction: number) => void;
  /** Aborting stops ffmpeg and rejects with the signal's reason. */
  signal?: AbortSignal;
}

/** Runs ffmpeg and resolves when it exits cleanly. Rejects with the end of its log if it fails. */
export function runFfmpeg(args: string[], options: RunFfmpegOptions): Promise<void> {
  const { signal } = options;
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);

    const child = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });

    // SIGTERM lets ffmpeg close its output file properly before it exits.
    const stop = () => child.kill("SIGTERM");
    signal?.addEventListener("abort", stop, { once: true });

    // Keep only the end of the log: ffmpeg prints a lot, and the error is usually at the bottom.
    const logTail: string[] = [];
    createInterface({ input: child.stderr }).on("line", (line) => {
      logTail.push(line);
      if (logTail.length > 20) logTail.shift();
    });

    // The progress pipe must be read or ffmpeg stalls once it fills up.
    createInterface({ input: child.stdout }).on("line", (line) => {
      const seconds = parseProgressSeconds(line);
      if (seconds !== undefined) {
        options.onProgress?.(Math.min(1, seconds / options.durationSeconds));
      }
    });

    child.on("error", (error: NodeJS.ErrnoException) => {
      reject(
        error.code === "ENOENT" ? new Error("ffmpeg is not installed or not on the PATH") : error,
      );
    });

    child.on("close", (code, killedBy) => {
      signal?.removeEventListener("abort", stop);
      // Report an abort as the abort, not as an ffmpeg failure.
      if (signal?.aborted) return reject(signal.reason);
      if (code === 0) return resolve();
      const reason = killedBy ? `was stopped by ${killedBy}` : `exited with code ${code}`;
      reject(new Error(`ffmpeg ${reason}:\n${logTail.join("\n")}`));
    });
  });
}
