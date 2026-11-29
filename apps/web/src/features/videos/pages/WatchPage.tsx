import { Link, useParams } from "react-router";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/Spinner";
import { VideoPlayer } from "@/features/videos/components/VideoPlayer";
import { usePlayback } from "@/features/videos/hooks/usePlayback";
import { pickSource } from "@/features/videos/utils/playback";

/** Watch one of your own videos. */
export function WatchPage() {
  const { id = "" } = useParams();
  const { state, retry } = usePlayback(id);
  const source = state.phase === "ready" ? pickSource(state.playback.sources) : undefined;

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <Link
        to="/"
        className="mb-5 inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-fg-muted outline-none transition-colors hover:text-fg focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeftIcon /> Your videos
      </Link>

      {state.phase === "loading" && (
        <div className="grid aspect-video place-items-center rounded-2xl bg-surface-muted text-fg-muted">
          <Spinner className="size-6" label="Loading video" />
        </div>
      )}

      {state.phase === "ready" && source && (
        <div className="animate-fade-up">
          <VideoPlayer
            // A new link means a new player, so it never keeps playing from an expired one.
            key={source.url}
            source={source}
            title={state.playback.title}
          />
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">{state.playback.title}</h1>
        </div>
      )}

      {state.phase === "missing" && (
        <div className="flex flex-col items-start gap-4">
          <Alert>We couldn't find that video.</Alert>
          <ButtonLink to="/" variant="secondary">
            Back to your videos
          </ButtonLink>
        </div>
      )}

      {state.phase === "not-ready" && (
        <div className="flex flex-col items-start gap-4">
          <Alert>
            This video isn't ready to watch yet. Try again once it's finished processing.
          </Alert>
          <ButtonLink to="/" variant="secondary">
            Back to your videos
          </ButtonLink>
        </div>
      )}

      {state.phase === "error" && (
        <div className="flex flex-col items-start gap-4">
          <Alert>We couldn't load this video. Check your connection and try again.</Alert>
          <Button variant="secondary" onClick={retry}>
            Try again
          </Button>
        </div>
      )}
    </main>
  );
}
