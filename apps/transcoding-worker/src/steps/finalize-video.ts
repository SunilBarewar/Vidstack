import { UnrecoverableError } from "bullmq";
import { db, type VideoModel } from "@vidstack/database";
import type { VideoInfo } from "@/lib/ffprobe";
import type { UploadedRendition } from "@/steps/upload-outputs";

/**
 * Records the uploaded renditions and marks the video READY, in one transaction so a video is
 * never READY without its renditions. Safe to run again for the same video: each rendition is
 * keyed by video, format and height, so a retry updates the rows instead of adding more.
 */
export async function finalizeVideo(
  video: Pick<VideoModel, "id">,
  source: Pick<VideoInfo, "durationSeconds">,
  renditions: UploadedRendition[],
): Promise<void> {
  await db.$transaction(async (tx) => {
    for (const rendition of renditions) {
      const data = {
        width: rendition.width,
        s3Key: rendition.s3Key,
        sizeBytes: BigInt(rendition.sizeBytes),
        durationSeconds: source.durationSeconds,
      };
      await tx.videoRendition.upsert({
        where: {
          videoId_format_height: { videoId: video.id, format: "MP4", height: rendition.height },
        },
        create: { videoId: video.id, format: "MP4", height: rendition.height, ...data },
        update: data,
      });
    }

    // Only a video still being processed becomes READY. If it was cancelled or changed under us,
    // throwing rolls back the renditions written above.
    const { count } = await tx.video.updateMany({
      where: { id: video.id, status: "PROCESSING" },
      data: { status: "READY", transcodedAt: new Date(), failureReason: null },
    });
    if (count === 0) {
      throw new UnrecoverableError(
        `video ${video.id} is no longer PROCESSING, so it was not saved`,
      );
    }
  });
}
