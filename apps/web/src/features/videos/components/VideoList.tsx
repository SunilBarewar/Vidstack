import type { Video, VideoVisibility } from "@/features/videos/api/videos";
import { VideoRow } from "@/features/videos/components/VideoRow";

interface VideoListProps {
  videos: Video[];
  onDelete: (id: string) => Promise<void>;
  onChangeVisibility: (id: string, visibility: VideoVisibility) => Promise<void>;
}

export function VideoList({ videos, onDelete, onChangeVisibility }: VideoListProps) {
  return (
    <ul
      aria-label="Your videos"
      className="animate-fade-up divide-y divide-border overflow-hidden rounded-card border border-border bg-surface shadow-card"
    >
      {videos.map((video) => (
        <VideoRow
          key={video.id}
          video={video}
          onDelete={onDelete}
          onChangeVisibility={onChangeVisibility}
        />
      ))}
    </ul>
  );
}
