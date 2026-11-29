import "@videojs/react/video/skin.css";
import { Video, VideoPlayer as Player, VideoSkin } from "@videojs/react/video";
import type { PlaybackSource } from "@/features/videos/api/videos";

interface VideoPlayerProps {
  source: PlaybackSource;
  title: string;
  /** Fill the space around it, with square corners, instead of sizing itself to the video. */
  fill?: boolean;
}

/** Plays one version of a video, with the player's own controls. */
export function VideoPlayer({ source, title, fill = false }: VideoPlayerProps) {
  return (
    <Player>
      <VideoSkin
        className={fill ? "bg-black" : "overflow-hidden rounded-2xl bg-black"}
        style={
          fill
            ? { width: "100%", height: "100%" }
            : { width: "100%", aspectRatio: `${source.width} / ${source.height}` }
        }
      >
        <Video src={source.url} playsInline preload="metadata" aria-label={title} />
      </VideoSkin>
    </Player>
  );
}
