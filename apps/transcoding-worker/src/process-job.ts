import type { Job } from "bullmq";
import type { TranscodeJobData } from "@vidstack/queue";
import { WORK_DIR } from "@/utils/constants";
import { createWorkDir, removeWorkDir } from "@/lib/work-dir";
import { downloadSource } from "@/steps/download-source";
import { finalizeVideo } from "@/steps/finalize-video";
import { transcodeVideo } from "@/steps/transcode-video";
import { uploadOutputs } from "@/steps/upload-outputs";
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

  const workDir = await createWorkDir(WORK_DIR, videoId);
  try {
    // 2. Download the video from S3
    const sourcePath = await downloadSource(video, workDir);
    log.info({ sourcePath }, "source downloaded");

    // 3. Transcode the video using ffmpeg
    const { source, renditions } = await transcodeVideo(sourcePath, workDir, {
      onProgress: (percent) => {
        void job.updateProgress(percent).catch(() => {});
      },
    });
    log.info(
      { renditions: renditions.map(({ height, sizeBytes }) => ({ height, sizeBytes })) },
      "video transcoded",
    );

    // 4. Upload the transcoded videos back to S3
    const uploaded = await uploadOutputs(video, renditions);
    log.info({ keys: uploaded.map(({ s3Key }) => s3Key) }, "renditions uploaded");

    // 5. Update the database
    await finalizeVideo(video, source, uploaded);

    log.info("transcoding finished");
  } finally {
    // 6. Clean up files, on success and failure alike. A cleanup error must not hide the
    // error that made the job fail, so it is only logged.
    await removeWorkDir(workDir).catch((error: unknown) => {
      log.warn({ err: error, workDir }, "failed to remove work directory");
    });
  }
}
