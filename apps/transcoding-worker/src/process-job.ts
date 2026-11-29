import type { Job } from "bullmq";
import type { TranscodeJobData } from "@vidstack/queue";
import { verifyVideo } from "@/steps/verify-video";
import { logger } from "@/utils/logger";

/**
 * Transcodes one video. A thrown error makes BullMQ retry the job, up to its attempt limit, so
 * errors must propagate: never catch one here without rethrowing it.
 */
export async function processTranscodeJob(job: Job<TranscodeJobData>): Promise<void> {
  const { videoId } = job.data;
  const log = logger.child({ jobId: job.id, videoId });

  // 1. Verify the video exists and is ready to transcode
  const video = await verifyVideo(videoId);
  log.info({ s3Key: video.s3Key }, "transcoding started");

  // 2. Download the video from S3

  // 3. Transcode the video using ffmpeg

  // 4. Upload the transcoded videos back to S3

  // 5. Update the database

  // 6. Clean up files (a try/finally around steps 2 to 5 once they create files)

  log.info("transcoding finished");
}
