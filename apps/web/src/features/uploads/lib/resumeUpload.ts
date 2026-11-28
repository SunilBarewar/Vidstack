import type { Body, Meta, UppyFile } from "@uppy/core";
import type { VideoUppy } from "@/features/uploads/lib/createUppy";

/**
 * Uppy's S3 plugin continues an existing upload, instead of creating a new one, when the file
 * carries that upload's id and key in `s3Multipart`. The plugin doesn't type this field, so
 * the access is kept in these two functions.
 */
export function attachUpload(
  uppy: VideoUppy,
  fileId: string,
  upload: { uploadId: string; key: string },
) {
  const state: object = { s3Multipart: { uploadId: upload.uploadId, key: upload.key } };
  uppy.setFileState(fileId, state);
}

/** The id of the earlier upload this file will continue, if one was attached. */
export function attachedUploadId(file: UppyFile<Meta, Body>): string | undefined {
  const { s3Multipart } = file as { s3Multipart?: { uploadId?: string } };
  return s3Multipart?.uploadId;
}
