import AwsS3 from "@uppy/aws-s3";
import Uppy from "@uppy/core";
import Dashboard from "@uppy/react/dashboard";
import { useState } from "react";
import { abortUpload, completeUpload, createUpload, listParts, signPart } from "@/features/uploads/api/uploads";
import "@uppy/core/css/style.min.css";
import "@uppy/dashboard/css/style.min.css";

/**
 * Uploads videos straight to S3 in parts, so an upload can be paused, resumed and
 * retried part by part. Our API starts, signs, completes and cancels each upload.
 */
function createUppy() {
  return new Uppy({
    restrictions: { allowedFileTypes: ["video/*"] },
  }).use(AwsS3, {
    shouldUseMultipart: true,

    async createMultipartUpload(file) {
      if (file.size === null) throw new Error("The file's size is unknown");
      return createUpload({
        filename: file.name ?? "video",
        mimeType: file.type,
        size: file.size,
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

export function VideoUploader() {
  // One Uppy instance for the component's lifetime.
  const [uppy] = useState(createUppy);

  return (
    <Dashboard
      uppy={uppy}
      width="100%"
      height={400}
      note="Video files only"
      proudlyDisplayPoweredByUppy={false}
    />
  );
}
