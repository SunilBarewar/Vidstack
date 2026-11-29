import type { Prisma } from "@vidstack/database";
import { HttpError } from "@/errors";
import { PLAYBACK_URL_TTL_SECONDS, signPlaybackUrl } from "@/lib/storage";

/** What playback needs from the database: a video with its MP4 versions, largest first. */
export const playbackInclude = {
  renditions: { where: { format: "MP4" }, orderBy: { height: "desc" } },
} as const satisfies Prisma.VideoInclude;

export type PlayableVideo = Prisma.VideoGetPayload<{ include: typeof playbackInclude }>;

/**
 * Where to stream a video from: one temporary link per converted version, largest first. The
 * caller has already decided the viewer may watch; this only checks the video is ready.
 */
export async function buildPlayback(video: PlayableVideo) {
  if (video.status !== "READY" || video.renditions.length === 0) {
    throw new HttpError(409, "This video isn't ready to watch yet.", "video_not_ready");
  }

  const sources = await Promise.all(
    video.renditions.map(async (rendition) => ({
      height: rendition.height,
      width: rendition.width,
      type: "video/mp4",
      url: await signPlaybackUrl(rendition.s3Key, "video/mp4"),
    })),
  );

  return {
    title: video.title,
    durationSeconds: video.renditions[0]!.durationSeconds,
    sources,
    expiresIn: PLAYBACK_URL_TTL_SECONDS,
  };
}
