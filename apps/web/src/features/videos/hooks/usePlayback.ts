import { useCallback, useEffect, useState } from "react";
import { getPlayback, type Playback } from "@/features/videos/api/videos";
import { ApiError } from "@/lib/api";

type State =
  | { phase: "loading" }
  | { phase: "ready"; playback: Playback }
  | { phase: "missing" }
  | { phase: "not-ready" }
  | { phase: "error" };

/** Fetches the links to stream a video from, and what to show while that happens or if it fails. */
export function usePlayback(id: string) {
  const [state, setState] = useState<State>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getPlayback(id, controller.signal)
      .then((playback) => setState({ phase: "ready", playback }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 404) setState({ phase: "missing" });
        else if (error instanceof ApiError && error.status === 409)
          setState({ phase: "not-ready" });
        else setState({ phase: "error" });
      });
    return () => controller.abort();
    // `attempt` isn't read in the effect: changing it is how `retry` runs the fetch again.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [id, attempt]);

  const retry = useCallback(() => {
    setState({ phase: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  return { state, retry };
}
