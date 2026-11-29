import type { Video } from "@/features/videos/api/videos";
import { VideoRow } from "@/features/videos/components/VideoRow";

interface VideoListProps {
  videos: Video[];
  onDelete: (id: string) => Promise<void>;
}

export function VideoList({ videos, onDelete }: VideoListProps) {
  return (
    <ul
      aria-label="Your videos"
      className="animate-fade-up divide-y divide-border overflow-hidden rounded-card border border-border bg-surface shadow-card"
    >
      {videos.map((video) => (
        <VideoRow key={video.id} video={video} onDelete={onDelete} />
      ))}
    </ul>
  );
}
