import { useParams } from "react-router";
import { Spinner } from "@/components/ui/Spinner";
import { VideoPlayer } from "@/features/videos/components/VideoPlayer";
import { useEmbedPlayback } from "@/features/videos/hooks/useEmbedPlayback";
import { pickSource } from "@/features/videos/utils/playback";

/** What to tell a viewer, in a few words, when the video can't be shown. */
const messages = {
  unavailable: "This video isn't available.",
  "not-allowed": "This video can't be shown on this website.",
  "not-ready": "This video isn't ready yet.",
} as const;

/**
 * The player that other websites put in a frame. It has no navigation and needs no sign-in, and
 * fills whatever space the website gives it.
 */
export function EmbedPage() {
  const { id = "" } = useParams();
  const { state, retry } = useEmbedPlayback(id);
  const source = state.phase === "ready" ? pickSource(state.playback.sources) : undefined;

  return (
    <div className="h-screen bg-black text-white">
      {state.phase === "loading" && (
        <div className="grid h-full place-items-center">
          <Spinner className="size-6" label="Loading video" />
        </div>
      )}

      {state.phase === "ready" && source && (
        <VideoPlayer key={source.url} source={source} title={state.playback.title} fill />
      )}

      {(state.phase === "unavailable" ||
        state.phase === "not-allowed" ||
        state.phase === "not-ready") && (
        <p role="alert" className="grid h-full place-items-center px-6 text-center text-sm">
          {messages[state.phase]}
        </p>
      )}

      {state.phase === "error" && (
        <div role="alert" className="grid h-full place-content-center justify-items-center gap-3">
          <p className="text-sm">We couldn't load this video.</p>
          <button
            type="button"
            onClick={retry}
            className="rounded-lg border border-white/30 px-3 py-1.5 text-sm font-medium outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
          >
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
