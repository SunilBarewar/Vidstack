import { UnrecoverableError, type Job } from "bullmq";
import { db } from "@vidstack/database";
import type { TranscodeJobData } from "@vidstack/queue";
import { logger } from "@/utils/logger";

/** Transcodes one video. A thrown error makes BullMQ retry the job, up to its attempt limit. */
export async function processTranscodeJob(job: Job<TranscodeJobData>): Promise<void> {
  const { videoId } = job.data;
  const log = logger.child({ jobId: job.id, videoId });

  const video = await db.video.findUnique({ where: { id: videoId } });
  // Retrying can't make a missing video appear, so fail the job straight away.
  if (!video) throw new UnrecoverableError(`video ${videoId} does not exist`);
  if (video.status !== "UPLOADED") {
    throw new UnrecoverableError(`video ${videoId} is ${video.status}, not UPLOADED`);
  }

  log.info({ s3Key: video.s3Key }, "transcoding started");
  // The download, ffmpeg and upload steps go here.
  log.info("transcoding finished");
}
