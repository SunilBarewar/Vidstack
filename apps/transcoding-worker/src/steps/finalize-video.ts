import { UnrecoverableError } from "bullmq";
import { db, type VideoModel } from "@vidstack/database";
import type { VideoInfo } from "@/lib/ffprobe";
import type { UploadedOutputs } from "@/steps/upload-outputs";

/**
 * Records the uploaded streaming sizes and marks the video READY, in one transaction so a video is
 * never READY without them. Safe to run again for the same video: each size is keyed by video,
 * format and height, so a retry updates the rows instead of adding more.
 */
export async function finalizeVideo(
  video: Pick<VideoModel, "id">,
  source: Pick<VideoInfo, "durationSeconds">,
  outputs: UploadedOutputs,
): Promise<void> {
  await db.$transaction(async (tx) => {
    // Each row points at that size's playlist. The master playlist's key follows from the video.
    for (const variant of outputs.variants) {
      const data = {
        width: variant.width,
        s3Key: variant.playlistKey,
        sizeBytes: BigInt(variant.sizeBytes),
        durationSeconds: source.durationSeconds,
      };
      await tx.videoRendition.upsert({
        where: {
          videoId_format_height: { videoId: video.id, format: "HLS", height: variant.height },
        },
        create: { videoId: video.id, format: "HLS", height: variant.height, ...data },
        update: data,
      });
    }

    // Only a video still being processed becomes READY. If it was cancelled or changed under us,
    // throwing rolls back the sizes written above.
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
