import { createWriteStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { GetObjectCommand, NoSuchKey } from "@aws-sdk/client-s3";
import { UnrecoverableError } from "bullmq";
import type { VideoModel } from "@vidstack/database";
import { env } from "@/config/env";
import { s3 } from "@/lib/s3";
import { logger } from "@/utils/logger";

/**
 * Downloads the uploaded video into `workDir` and returns its path. The file is streamed to disk,
 * never held in memory, because videos can be many gigabytes.
 */
export async function downloadSource(
  video: Pick<VideoModel, "s3Key" | "sizeBytes">,
  workDir: string,
  signal?: AbortSignal,
): Promise<string> {
  // Keep a short, plain extension (like .mp4) so tools can recognise the file.
  const extension = path.extname(video.s3Key).toLowerCase();
  const destination = path.join(
    workDir,
    `source${/^\.[a-z0-9]{1,8}$/.test(extension) ? extension : ""}`,
  );

  logger.info(`Temp input destination: ${destination}`);

  let body: unknown;
  try {
    ({ Body: body } = await s3.send(
      new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: video.s3Key }),
      { abortSignal: signal },
    ));
  } catch (error) {
    // Retrying can't bring back an object that isn't there.
    if (error instanceof NoSuchKey) {
      throw new UnrecoverableError(`source file ${video.s3Key} is missing from S3`);
    }
    throw error;
  }
  if (!(body instanceof Readable)) {
    throw new Error(`S3 returned no readable body for ${video.s3Key}`);
  }

  await pipeline(body, createWriteStream(destination), { signal });

  // A cut-off download would otherwise be transcoded into a broken video. Throwing makes the
  // job retry the download.
  const { size } = await stat(destination);
  if (BigInt(size) !== video.sizeBytes) {
    throw new Error(`downloaded ${size} bytes of ${video.s3Key}, expected ${video.sizeBytes}`);
  }

  return destination;
}
