import type { Video } from "@/features/videos/api/videos";
import { VideoRow } from "@/features/videos/components/VideoRow";

export function VideoList({ videos }: { videos: Video[] }) {
  return (
    <ul
      aria-label="Your videos"
      className="animate-fade-up divide-y divide-border overflow-hidden rounded-card border border-border bg-surface shadow-card"
    >
      {videos.map((video) => (
        <VideoRow key={video.id} video={video} />
      ))}
    </ul>
  );
}
