import { db, type VideoStatus } from "@vidstack/database";

/** The statuses a video can be transcoded from. PROCESSING covers a job redelivered after a crash. */
export const TRANSCODABLE_STATUSES: VideoStatus[] = ["UPLOADED", "PROCESSING"];

/**
 * Marks the video as failed. Only videos that are still waiting or mid-transcode change, so a
 * duplicate job can never overwrite a video that is already READY or was cancelled.
 */
export async function markVideoFailed(videoId: string, reason: string): Promise<void> {
  await db.video.updateMany({
    where: { id: videoId, status: { in: TRANSCODABLE_STATUSES } },
    data: { status: "FAILED", failureReason: reason.slice(0, 1000) },
  });
}
