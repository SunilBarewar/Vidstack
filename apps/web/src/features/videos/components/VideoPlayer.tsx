import "@videojs/react/video/skin.css";
import { Video, VideoPlayer as Player, VideoSkin } from "@videojs/react/video";
import type { PlaybackSource } from "@/features/videos/api/videos";

interface VideoPlayerProps {
  source: PlaybackSource;
  title: string;
}

/** Plays one version of a video, with the player's own controls. */
export function VideoPlayer({ source, title }: VideoPlayerProps) {
  return (
    <Player>
      <VideoSkin
        className="overflow-hidden rounded-2xl bg-black"
        style={{ width: "100%", aspectRatio: `${source.width} / ${source.height}` }}
      >
        <Video src={source.url} playsInline preload="metadata" aria-label={title} />
      </VideoSkin>
    </Player>
  );
}
