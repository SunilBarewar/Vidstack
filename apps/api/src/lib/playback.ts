import type { Prisma } from "@vidstack/database";
import { API_PREFIX } from "@/config/constants";
import { HttpError } from "@/errors";
import { PLAYBACK_SESSION_SECONDS, signPlaybackToken } from "@/lib/playback-token";

/** What playback needs from the database: a video with its streaming sizes, largest first. */
export const playbackInclude = {
  renditions: { where: { format: "HLS" }, orderBy: { height: "desc" } },
} as const satisfies Prisma.VideoInclude;

export type PlayableVideo = Prisma.VideoGetPayload<{ include: typeof playbackInclude }>;

/**
 * Where to stream a video from: the address of its master playlist, with a token that unlocks
 * just this video for a while. The caller has already decided the viewer may watch; this only
 * checks the video is ready.
 */
export async function buildPlayback(video: PlayableVideo) {
  if (video.status !== "READY" || video.renditions.length === 0) {
    throw new HttpError(409, "This video isn't ready to watch yet.", "video_not_ready");
  }

  const token = await signPlaybackToken(video.id);
  return {
    title: video.title,
    durationSeconds: video.renditions[0]!.durationSeconds,
    hlsUrl: `${API_PREFIX}/hls/${video.id}/master.m3u8?token=${encodeURIComponent(token)}`,
    expiresIn: PLAYBACK_SESSION_SECONDS,
  };
}
