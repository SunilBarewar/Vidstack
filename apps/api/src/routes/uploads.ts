import { randomUUID } from "node:crypto";
import path from "node:path";
import { AbortMultipartUploadCommand, CreateMultipartUploadCommand } from "@aws-sdk/client-s3";
import { db, type VideoModel } from "@vidstack/database";
import { Router } from "express";
import { z } from "zod";
import { env } from "@/config/env";
import { s3 } from "@/lib/s3";
import { requireAuth } from "@/middleware/require-auth";
import { sendSuccess } from "@/utils/response";
import { parse } from "@/utils/validation";

/** The video fields that are safe to send to clients, with `sizeBytes` as a JSON-safe number. */
function toPublicVideo(video: VideoModel) {
  return {
    id: video.id,
    title: video.title,
    filename: video.filename,
    mimeType: video.mimeType,
    sizeBytes: Number(video.sizeBytes),
    status: video.status,
    uploadedAt: video.uploadedAt,
    createdAt: video.createdAt,
    updatedAt: video.updatedAt,
  };
}

/**
 * Builds the object key from ids we generate, never from the raw filename, so a filename
 * can't change where the file is stored. Only a short, plain extension is kept.
 */
function buildS3Key(accountId: string, videoId: string, filename: string): string {
  const extension = path.extname(filename).toLowerCase();
  const safeExtension = /^\.[a-z0-9]{1,8}$/.test(extension) ? extension : "";
  return `videos/${accountId}/${videoId}${safeExtension}`;
}

export function uploadsRouter(): Router {
  const router = Router();

  router.use(requireAuth);

  const createUploadSchema = z.object({
    filename: z.string().trim().min(1, "Filename is required").max(255),
    mimeType: z.string().regex(/^video\/[\w.+-]+$/, "Only video files can be uploaded"),
    size: z
      .number()
      .int()
      .positive()
      .max(env.UPLOAD_MAX_BYTES, `Videos can be at most ${env.UPLOAD_MAX_BYTES} bytes`),
  });

  // Starts a multipart upload. The browser then uploads the parts straight to S3.
  router.post("/", async (req, res) => {
    const input = parse(createUploadSchema, req.body);
    const accountId = req.accountId!;
    const videoId = randomUUID();
    const s3Key = buildS3Key(accountId, videoId, input.filename);

    const { UploadId: uploadId } = await s3.send(
      new CreateMultipartUploadCommand({
        Bucket: env.S3_BUCKET,
        Key: s3Key,
        ContentType: input.mimeType,
      }),
    );
    if (!uploadId) {
      throw new Error("S3 did not return an UploadId");
    }

    try {
      const video = await db.video.create({
        data: {
          id: videoId,
          accountId,
          title: path.parse(input.filename).name || input.filename,
          filename: input.filename,
          mimeType: input.mimeType,
          sizeBytes: BigInt(input.size),
          s3Key,
          uploadId,
        },
      });
      sendSuccess(res, {
        status: 201,
        message: "Upload started",
        data: { uploadId, key: s3Key, video: toPublicVideo(video) },
      });
    } catch (error) {
      // Without a row nobody can finish or cancel this upload, so cancel it now
      // instead of leaving parts in the bucket that are billed but never used.
      await s3
        .send(
          new AbortMultipartUploadCommand({
            Bucket: env.S3_BUCKET,
            Key: s3Key,
            UploadId: uploadId,
          }),
        )
        .catch((abortError: unknown) => {
          req.log.error({ err: abortError, s3Key, uploadId }, "failed to abort orphaned upload");
        });
      throw error;
    }
  });

  return router;
}
