import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { useAuth } from "@/features/auth";
import { EmptyVideos } from "@/features/videos/components/EmptyVideos";
import { VideoList } from "@/features/videos/components/VideoList";
import { VideosSkeleton } from "@/features/videos/components/VideosSkeleton";
import { useVideos } from "@/features/videos/hooks/useVideos";

export function VideosPage() {
  const { account } = useAuth();
  const { videos, phase, hasMore, more, loadMore, retry, remove, changeVisibility } = useVideos();
  const firstName = account?.name.trim().split(/\s+/)[0];

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-8 flex animate-fade-up flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-primary-text">
            {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-[34px]">Your videos</h1>
          <p className="mt-2 max-w-xl text-[15px] text-fg-muted">
            Everything you've uploaded, and where each video stands.
          </p>
        </div>
        <ButtonLink to="/upload" className="shrink-0 self-start sm:self-auto">
          Upload a video
        </ButtonLink>
      </div>

      {phase === "loading" && <VideosSkeleton />}

      {phase === "error" && (
        <div className="flex flex-col items-start gap-4">
          <Alert>We couldn't load your videos. Check your connection and try again.</Alert>
          <Button variant="secondary" onClick={retry}>
            Try again
          </Button>
        </div>
      )}

      {phase === "ready" && videos.length === 0 && <EmptyVideos />}

      {phase === "ready" && videos.length > 0 && (
        <div className="flex flex-col gap-5">
          <VideoList videos={videos} onDelete={remove} onChangeVisibility={changeVisibility} />

          {more === "error" && <Alert>We couldn't load more videos. Try again.</Alert>}
          {hasMore && (
            <Button
              variant="secondary"
              className="self-center"
              loading={more === "loading"}
              loadingText="Loading…"
              onClick={() => void loadMore()}
            >
              Show more videos
            </Button>
          )}
        </div>
      )}
    </main>
  );
}
