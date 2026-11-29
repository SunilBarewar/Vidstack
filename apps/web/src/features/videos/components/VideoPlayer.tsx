import "@videojs/react/video/skin.css";
import { HlsJsVideo } from "@videojs/react/media/hlsjs-video";
import { VideoPlayer as Player, VideoSkin } from "@videojs/react/video";

interface VideoPlayerProps {
  /** The address of the video's HLS playlist. */
  src: string;
  title: string;
  /** Fill the space around it, with square corners, instead of sizing itself to a 16:9 box. */
  fill?: boolean;
}

/**
 * Streams a video with the player's own controls. The player starts at a size that suits the
 * connection and switches as it changes, and the settings menu lets the viewer pick one.
 */
export function VideoPlayer({ src, title, fill = false }: VideoPlayerProps) {
  return (
    <Player>
      <VideoSkin
        className={fill ? "bg-black" : "overflow-hidden rounded-2xl bg-black"}
        style={fill ? { width: "100%", height: "100%" } : { width: "100%", aspectRatio: "16 / 9" }}
      >
        <HlsJsVideo src={src} playsInline preload="metadata" aria-label={title} />
      </VideoSkin>
    </Player>
  );
}
