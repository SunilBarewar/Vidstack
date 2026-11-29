import { WaitingError, type Job } from "bullmq";
import type { TranscodeJobData } from "@vidstack/queue";
import { WORK_DIR } from "@/utils/constants";
import { assertDiskSpace, requiredDiskBytes } from "@/lib/disk-space";
import { shutdownSignal } from "@/lib/shutdown";
import { createWorkDir, removeWorkDir } from "@/lib/work-dir";
import { downloadSource } from "@/steps/download-source";
import { finalizeVideo } from "@/steps/finalize-video";
import { packageHls } from "@/steps/package-hls";
import { transcodeVideo } from "@/steps/transcode-video";
import { uploadOutputs } from "@/steps/upload-outputs";
import { verifyVideo } from "@/steps/verify-video";
import { logger } from "@/utils/logger";

/**
 * Transcodes one video. A thrown error makes BullMQ retry the job, up to its attempt limit, so
 * errors must propagate: any catch here must rethrow.
 */
export async function processTranscodeJob(
  job: Job<TranscodeJobData>,
  token?: string,
): Promise<void> {
  const { videoId } = job.data;
  const log = logger.child({ jobId: job.id, videoId });

  // 1. Verify the video exists and is ready to transcode
  const video = await verifyVideo(videoId);
  if (!video) {
    log.info("video is already transcoded, nothing to do");
    return;
  }
  log.info({ s3Key: video.s3Key }, "transcoding started");

  const workDir = await createWorkDir(WORK_DIR, videoId);
  try {
    // Fail early with a clear message rather than running out of disk halfway through.
    await assertDiskSpace(workDir, requiredDiskBytes(video.sizeBytes));

    // 2. Download the video from S3
    const sourcePath = await downloadSource(video, workDir, shutdownSignal);
    log.info({ sourcePath }, "source downloaded");

    // 3. Transcode the video using ffmpeg
    const { source, renditions } = await transcodeVideo(sourcePath, workDir, {
      signal: shutdownSignal,
      onProgress: (percent) => {
        void job.updateProgress(percent).catch(() => {});
      },
    });
    log.info(
      { renditions: renditions.map(({ height, sizeBytes }) => ({ height, sizeBytes })) },
      "video transcoded",
    );

    // 4. Cut each size into streaming segments. The MP4s only live in the work directory: they
    // are the input for this step and are deleted with it.
    const hls = await packageHls(renditions, workDir, source.durationSeconds, shutdownSignal);
    log.info({ sizes: hls.variants.map(({ height }) => height) }, "video packaged for streaming");

    // 5. Upload the streaming files back to S3
    const uploaded = await uploadOutputs(video, hls, shutdownSignal);
    log.info({ masterKey: uploaded.masterKey }, "streaming files uploaded");

    // 6. Update the database
    await finalizeVideo(video, source, uploaded);

    log.info("transcoding finished");
  } catch (error) {
    // The worker is shutting down, not the video failing. Put the job back in the queue without
    // using up an attempt, so the next worker to start (or another one) picks it up again.
    if (shutdownSignal.aborted && token) {
      log.info("shutdown interrupted the job, returning it to the queue");
      await job.moveToWait(token);
      throw new WaitingError();
    }
    throw error;
  } finally {
    // 7. Clean up files, on success and failure alike. A cleanup error must not hide the
    // error that made the job fail, so it is only logged.
    await removeWorkDir(workDir).catch((error: unknown) => {
      log.warn({ err: error, workDir }, "failed to remove work directory");
    });
  }
}
