import { createReadStream } from "node:fs";
import { Upload } from "@aws-sdk/lib-storage";
import type { VideoModel } from "@vidstack/database";
import { buildRenditionKey } from "@vidstack/storage";
import { env } from "@/config/env";
import { s3 } from "@/lib/s3";
import type { TranscodedRendition } from "@/steps/transcode-video";

export interface UploadedRendition extends TranscodedRendition {
  s3Key: string;
}

/**
 * Bytes per part of a multipart upload. S3's minimum is 5 MiB and it allows 10,000 parts, so
 * 16 MiB leaves room for files up to about 160 GB.
 */
const PART_SIZE_BYTES = 16 * 1024 * 1024;

/** Uploads each transcoded file to S3, one after the other, and returns where each one went. */
export async function uploadOutputs(
  video: Pick<VideoModel, "id" | "accountId">,
  renditions: TranscodedRendition[],
  signal?: AbortSignal,
): Promise<UploadedRendition[]> {
  const uploaded: UploadedRendition[] = [];

  // One at a time: they share the same network link, so running them together gains nothing.
  for (const rendition of renditions) {
    const s3Key = buildRenditionKey(video.accountId, video.id, rendition.height);

    // The file is streamed in parts, never read into memory. Upload splits large files into a
    // multipart upload, and abandons it (so no parts are left billing) if one fails.
    const upload = new Upload({
      client: s3,
      partSize: PART_SIZE_BYTES,
      params: {
        Bucket: env.S3_BUCKET,
        Key: s3Key,
        Body: createReadStream(rendition.filePath),
        ContentType: "video/mp4",
      },
    });
    // On shutdown, abandon the upload so S3 doesn't keep (and bill for) the parts sent so far.
    const abort = () => void upload.abort();
    if (signal?.aborted) abort();
    signal?.addEventListener("abort", abort, { once: true });
    try {
      await upload.done();
    } finally {
      signal?.removeEventListener("abort", abort);
    }

    uploaded.push({ ...rendition, s3Key });
  }

  return uploaded;
}
