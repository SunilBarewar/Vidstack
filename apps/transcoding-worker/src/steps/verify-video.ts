import { UnrecoverableError } from "bullmq";
import { db, type VideoModel } from "@vidstack/database";
import { TRANSCODABLE_STATUSES } from "@/lib/video-status";

/**
 * Loads the video and marks it PROCESSING. Retrying can't fix a missing video or one in the
 * wrong state, so those fail the job straight away instead of using up its attempts.
 */
export async function verifyVideo(videoId: string): Promise<VideoModel> {
  const video = await db.video.findUnique({ where: { id: videoId } });
  if (!video) throw new UnrecoverableError(`video ${videoId} does not exist`);
  if (!TRANSCODABLE_STATUSES.includes(video.status)) {
    throw new UnrecoverableError(`video ${videoId} is ${video.status}, not UPLOADED`);
  }

  // Conditional, so the video can't be moved if its status changed since the read above.
  const { count } = await db.video.updateMany({
    where: { id: videoId, status: { in: TRANSCODABLE_STATUSES } },
    data: { status: "PROCESSING", processingStartedAt: new Date(), failureReason: null },
  });
  if (count === 0) throw new UnrecoverableError(`video ${videoId} changed state while starting`);

  return { ...video, status: "PROCESSING" };
}
