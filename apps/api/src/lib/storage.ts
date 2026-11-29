import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { VideoModel } from "@vidstack/database";
import { renditionsPrefix } from "@vidstack/storage";
import { env } from "@/config/env";
import { s3 } from "@/lib/s3";

/** S3 deletes at most this many objects per request. */
const DELETE_BATCH_SIZE = 1000;

/** Every key under `prefix`, listed a page at a time. */
async function listKeys(prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let token: string | undefined;
  for (;;) {
    const page = await s3.send(
      new ListObjectsV2Command({
        Bucket: env.S3_BUCKET,
        Prefix: prefix,
        ContinuationToken: token,
      }),
    );
    for (const object of page.Contents ?? []) {
      if (object.Key) keys.push(object.Key);
    }
    // Stop unless S3 says there's more and gave a new place to continue from.
    if (!page.IsTruncated || !page.NextContinuationToken || page.NextContinuationToken === token) {
      return keys;
    }
    token = page.NextContinuationToken;
  }
}

/**
 * Deletes a video's files from S3: the uploaded original, and everything the transcoder made.
 * The transcoded files are found by listing the video's folder rather than from the database, so
 * files from an attempt that never finished are removed too. Deleting what's already gone is fine,
 * so this can safely be run again after a failure.
 */
export async function deleteVideoFiles(
  video: Pick<VideoModel, "id" | "accountId" | "s3Key">,
): Promise<void> {
  const keys = [video.s3Key, ...(await listKeys(renditionsPrefix(video.accountId, video.id)))];

  for (let start = 0; start < keys.length; start += DELETE_BATCH_SIZE) {
    const batch = keys.slice(start, start + DELETE_BATCH_SIZE);
    const result = await s3.send(
      new DeleteObjectsCommand({
        Bucket: env.S3_BUCKET,
        Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
      }),
    );
    // DeleteObjects answers 200 even when some keys failed, and lists those in `Errors`.
    if (result.Errors?.length) {
      const first = result.Errors[0];
      throw new Error(
        `S3 could not delete ${result.Errors.length} file(s), for example ${first?.Key}: ${first?.Message}`,
      );
    }
  }
}

/** How long a playback URL works. Long enough to watch a film from one page load. */
export const PLAYBACK_URL_TTL_SECONDS = 60 * 60; // 1 hour

/**
 * A temporary link a browser can stream `key` from. The bucket stays private: the link stops
 * working after `PLAYBACK_URL_TTL_SECONDS`, so a copied link doesn't give access for good.
 */
export function signPlaybackUrl(
  key: string,
  contentType: string,
  expiresIn = PLAYBACK_URL_TTL_SECONDS,
): Promise<string> {
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      ResponseContentType: contentType,
      ResponseContentDisposition: "inline",
    }),
    { expiresIn },
  );
}

/** The text of a small file in the bucket, such as a playlist. `null` if there is no such file. */
export async function readTextObject(key: string): Promise<string | null> {
  try {
    const object = await s3.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
    return (await object.Body?.transformToString()) ?? null;
  } catch (error) {
    if (error instanceof NoSuchKey) return null;
    throw error;
  }
}
