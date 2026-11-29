import { createReadStream } from "node:fs";
import { Upload } from "@aws-sdk/lib-storage";
import { env } from "@/config/env";
import { s3 } from "@/lib/s3";

/**
 * Bytes per part of a multipart upload. S3's minimum is 5 MiB and it allows 10,000 parts, so
 * 16 MiB leaves room for files up to about 160 GB.
 */
const PART_SIZE_BYTES = 16 * 1024 * 1024;

/**
 * Uploads one local file to `key` in the bucket. The file is streamed in parts, never read into
 * memory. Upload splits large files into a multipart upload, and abandons it (so no parts are left
 * billing) if one fails. Aborting `signal` abandons it too.
 */
export async function uploadFile(
  filePath: string,
  key: string,
  contentType: string,
  signal?: AbortSignal,
): Promise<void> {
  const upload = new Upload({
    client: s3,
    partSize: PART_SIZE_BYTES,
    params: {
      Bucket: env.S3_BUCKET,
      Key: key,
      Body: createReadStream(filePath),
      ContentType: contentType,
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
}
