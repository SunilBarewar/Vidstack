import { randomUUID } from "node:crypto";
import path from "node:path";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  ListPartsCommand,
  NoSuchUpload,
  S3ServiceException,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { db, type VideoModel } from "@vidstack/database";
import { Router } from "express";
import { z } from "zod";
import { env } from "@/config/env";
import { HttpError } from "@/errors";
import { s3 } from "@/lib/s3";
import { requireAuth } from "@/middleware/require-auth";
import { sendSuccess } from "@/utils/response";
import { parse } from "@/utils/validation";

/** How long a presigned part URL works. Uppy signs each part just before uploading it. */
const PART_URL_TTL_SECONDS = 15 * 60;

/** The most unfinished uploads listed at once. Older ones can still be cancelled by id. */
const MAX_IN_PROGRESS = 20;

const uploadParamsSchema = z.object({
  uploadId: z.string().min(1),
});

/** S3 numbers parts from 1 to 10,000. */
const partParamsSchema = uploadParamsSchema.extend({
  partNumber: z.coerce.number().int().min(1).max(10_000),
});

const completeUploadSchema = z.object({
  parts: z
    .array(
      z.object({
        PartNumber: z.number().int().min(1).max(10_000),
        ETag: z.string().min(1).max(128),
      }),
    )
    .min(1, "At least one part is required")
    .max(10_000)
    .refine(
      (parts) => new Set(parts.map((part) => part.PartNumber)).size === parts.length,
      "Each part number can only appear once",
    ),
});

/** S3 errors that mean the client sent a wrong or incomplete list of parts. */
const INVALID_PARTS_ERRORS = new Set(["InvalidPart", "InvalidPartOrder", "EntityTooSmall"]);

/**
 * Finds the in-progress upload with this id that belongs to the account. Another account's
 * upload is reported as not found, so ids can't be probed.
 */
async function findActiveUpload(accountId: string, uploadId: string): Promise<VideoModel> {
  const video = await db.video.findUnique({ where: { uploadId } });
  if (!video || video.accountId !== accountId) {
    throw new HttpError(404, "Upload not found", "upload_not_found");
  }
  if (video.status !== "UPLOADING") {
    throw new HttpError(409, "This upload is already finished or cancelled", "upload_not_active");
  }
  return video;
}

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
    /** `File.lastModified` in the browser: milliseconds since the epoch. Optional. */
    lastModified: z.number().int().nonnegative().optional(),
  });

  // Lists the account's unfinished uploads, newest first, so the browser can offer to continue
  // one when the person picks the same file again. Registered before the `/:uploadId` routes.
  router.get("/in-progress", async (req, res) => {
    const videos = await db.video.findMany({
      where: { accountId: req.accountId!, status: "UPLOADING" },
      orderBy: { createdAt: "desc" },
      take: MAX_IN_PROGRESS,
    });
    sendSuccess(res, {
      message: "Unfinished uploads",
      data: {
        uploads: videos.map((video) => ({
          uploadId: video.uploadId,
          key: video.s3Key,
          filename: video.filename,
          mimeType: video.mimeType,
          sizeBytes: Number(video.sizeBytes),
          lastModified: video.fileLastModified?.getTime() ?? null,
          createdAt: video.createdAt,
        })),
      },
    });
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
          fileLastModified: input.lastModified === undefined ? null : new Date(input.lastModified),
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

  // Lists the parts S3 already has, so a resumed upload only sends the missing ones.
  router.get("/:uploadId/parts", async (req, res) => {
    const { uploadId } = parse(uploadParamsSchema, req.params);
    const video = await findActiveUpload(req.accountId!, uploadId);

    // S3 returns at most 1,000 parts per page, and an upload can have 10,000.
    //
    // Paged by hand on purpose: the SDK's `paginateListParts` keeps going while
    // `NextPartNumberMarker` is set and ignores `IsTruncated`. S3 sets that marker even on the
    // last page, so the paginator can request pages forever and this route never answers.
    const parts: { PartNumber: number; ETag: string; Size: number }[] = [];
    try {
      let marker: string | undefined;
      for (;;) {
        const page = await s3.send(
          new ListPartsCommand({
            Bucket: env.S3_BUCKET,
            Key: video.s3Key,
            UploadId: uploadId,
            PartNumberMarker: marker,
          }),
        );
        for (const part of page.Parts ?? []) {
          if (part.PartNumber && part.ETag && part.Size !== undefined) {
            parts.push({ PartNumber: part.PartNumber, ETag: part.ETag, Size: part.Size });
          }
        }
        // Stop unless S3 says there's more and gave a new place to continue from.
        if (
          !page.IsTruncated ||
          !page.NextPartNumberMarker ||
          page.NextPartNumberMarker === marker
        ) {
          break;
        }
        marker = page.NextPartNumberMarker;
      }
    } catch (error) {
      // The upload was aborted on S3's side, for example by a bucket lifecycle rule.
      if (error instanceof NoSuchUpload) {
        throw new HttpError(404, "Upload not found", "upload_not_found");
      }
      throw error;
    }

    // Field names match S3's, which is what Uppy's `listParts` expects.
    sendSuccess(res, { message: "Uploaded parts", data: { parts } });
  });

  // Returns a presigned URL the browser PUTs one part to.
  router.get("/:uploadId/parts/:partNumber", async (req, res) => {
    const { uploadId, partNumber } = parse(partParamsSchema, req.params);
    const video = await findActiveUpload(req.accountId!, uploadId);

    const url = await getSignedUrl(
      s3,
      new UploadPartCommand({
        Bucket: env.S3_BUCKET,
        Key: video.s3Key,
        UploadId: uploadId,
        PartNumber: partNumber,
      }),
      { expiresIn: PART_URL_TTL_SECONDS },
    );
    sendSuccess(res, {
      message: "Part URL signed",
      data: { url, expiresIn: PART_URL_TTL_SECONDS },
    });
  });

  // Joins the uploaded parts into the final object and marks the video as uploaded.
  router.post("/:uploadId/complete", async (req, res) => {
    const { uploadId } = parse(uploadParamsSchema, req.params);
    const { parts } = parse(completeUploadSchema, req.body);
    const video = await findActiveUpload(req.accountId!, uploadId);

    let location: string | undefined;
    try {
      const result = await s3.send(
        new CompleteMultipartUploadCommand({
          Bucket: env.S3_BUCKET,
          Key: video.s3Key,
          UploadId: uploadId,
          // S3 requires the parts in ascending order.
          MultipartUpload: { Parts: parts.toSorted((a, b) => a.PartNumber - b.PartNumber) },
        }),
      );
      location = result.Location;
    } catch (error) {
      if (error instanceof NoSuchUpload) {
        throw new HttpError(404, "Upload not found", "upload_not_found");
      }
      if (error instanceof S3ServiceException && INVALID_PARTS_ERRORS.has(error.name)) {
        throw new HttpError(400, error.message, "invalid_parts");
      }
      throw error;
    }

    const updated = await db.video.update({
      where: { id: video.id },
      data: { status: "UPLOADED", uploadedAt: new Date() },
    });
    sendSuccess(res, {
      message: "Upload completed",
      data: { location, video: toPublicVideo(updated) },
    });
  });

  // Cancels the upload. S3 deletes the parts uploaded so far.
  router.delete("/:uploadId", async (req, res) => {
    const { uploadId } = parse(uploadParamsSchema, req.params);
    const video = await findActiveUpload(req.accountId!, uploadId);

    try {
      await s3.send(
        new AbortMultipartUploadCommand({
          Bucket: env.S3_BUCKET,
          Key: video.s3Key,
          UploadId: uploadId,
        }),
      );
    } catch (error) {
      // Already gone on S3's side, for example removed by a lifecycle rule. The goal is
      // met either way, so still mark the video as aborted.
      if (!(error instanceof NoSuchUpload)) throw error;
    }

    const updated = await db.video.update({
      where: { id: video.id },
      data: { status: "ABORTED" },
    });
    sendSuccess(res, { message: "Upload cancelled", data: { video: toPublicVideo(updated) } });
  });

  return router;
}
