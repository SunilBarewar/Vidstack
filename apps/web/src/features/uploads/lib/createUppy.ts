import AwsS3 from "@uppy/aws-s3";
import Uppy from "@uppy/core";
import {
  abortUpload,
  completeUpload,
  createUpload,
  listParts,
  signPart,
} from "@/features/uploads/api/uploads";

/** Matches the API's default `UPLOAD_MAX_BYTES` (10 GiB). The API enforces its own limit too. */
export const MAX_VIDEO_BYTES = 10 * 1024 ** 3;

const MIN_PART_BYTES = 5 * 1024 ** 2;
const MAX_PARTS = 10_000;

/**
 * Bytes per part: S3's 5 MiB minimum, grown so a file never needs more than 10,000 parts.
 * Set explicitly (it's also Uppy's default) so the UI can work out how much of a paused
 * upload S3 has really stored.
 */
export function partSize(fileSize: number): number {
  return Math.max(MIN_PART_BYTES, Math.ceil(fileSize / MAX_PARTS));
}

/** The size of one part, in bytes. The last part is usually smaller than the rest. */
export function partBytes(fileSize: number, partNumber: number): number {
  const size = partSize(fileSize);
  const start = (partNumber - 1) * size;
  return Math.max(0, Math.min(size, fileSize - start));
}

/**
 * Creates the upload engine. Uppy only manages the file and the transfer; all UI is ours.
 * One video at a time. Picking it only adds it; the upload starts when `uppy.upload()` runs.
 *
 * The video goes straight to S3 in parts, so it can be paused, resumed and retried part by
 * part. Our API starts, signs, completes and cancels the upload.
 */
export function createUppy() {
  return new Uppy({
    // Let people check the video before sending it. The UI calls `uppy.upload()`.
    autoProceed: false,
    restrictions: {
      allowedFileTypes: ["video/*"],
      maxFileSize: MAX_VIDEO_BYTES,
      maxNumberOfFiles: 1,
    },
    locale: {
      pluralize: (n) => (n === 1 ? 0 : 1),
      strings: {
        youCanOnlyUploadFileTypes: "Only video files can be uploaded",
        exceedsSize: "Larger than the %{size} limit",
      },
    },
  }).use(AwsS3, {
    shouldUseMultipart: true,
    getChunkSize: (file) => partSize(file.size),

    async createMultipartUpload(file) {
      if (file.size === null) throw new Error("The file's size is unknown");
      return createUpload({
        filename: file.name ?? "video",
        mimeType: file.type,
        size: file.size,
        // Lets us recognise this same file later, if the upload is interrupted.
        lastModified: file.data instanceof File ? file.data.lastModified : undefined,
      });
    },

    async signPart(_file, { uploadId, partNumber, signal }) {
      const { url } = await signPart(uploadId, partNumber, signal);
      return { method: "PUT", url };
    },

    listParts(_file, { uploadId, signal }) {
      if (!uploadId) throw new Error("Missing upload id");
      return listParts(uploadId, signal);
    },

    completeMultipartUpload(_file, { uploadId, parts, signal }) {
      const finished = parts.flatMap(({ PartNumber, ETag }) =>
        PartNumber && ETag ? [{ PartNumber, ETag }] : [],
      );
      return completeUpload(uploadId, finished, signal);
    },

    async abortMultipartUpload(_file, { uploadId, signal }) {
      if (!uploadId) return;
      await abortUpload(uploadId, signal);
    },
  });
}

export type VideoUppy = ReturnType<typeof createUppy>;
