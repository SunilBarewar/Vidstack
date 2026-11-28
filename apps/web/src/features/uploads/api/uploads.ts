import { apiRequest } from "@/lib/api";

/** One finished part of a multipart upload, as S3 names the fields. */
export interface UploadedPart {
  PartNumber: number;
  ETag: string;
  Size?: number;
}

/** S3 upload ids can contain characters that aren't safe in a URL path. */
const uploadPath = (uploadId: string) => `/uploads/${encodeURIComponent(uploadId)}`;

/** Starts a multipart upload. The server picks the S3 key. */
export function createUpload(
  file: { filename: string; mimeType: string; size: number },
  signal?: AbortSignal,
) {
  return apiRequest<{ uploadId: string; key: string }>("/uploads", {
    method: "POST",
    body: file,
    signal,
  });
}

/** Returns a presigned URL to PUT one part to. */
export function signPart(uploadId: string, partNumber: number, signal?: AbortSignal) {
  return apiRequest<{ url: string; expiresIn: number }>(
    `${uploadPath(uploadId)}/parts/${partNumber}`,
    { signal },
  );
}

/** Lists the parts S3 already has, so a resumed upload skips them. */
export async function listParts(uploadId: string, signal?: AbortSignal) {
  const { parts } = await apiRequest<{ parts: UploadedPart[] }>(`${uploadPath(uploadId)}/parts`, {
    signal,
  });
  return parts;
}

/** Joins the parts into the final file. */
export function completeUpload(
  uploadId: string,
  parts: { PartNumber: number; ETag: string }[],
  signal?: AbortSignal,
) {
  return apiRequest<{ location?: string }>(`${uploadPath(uploadId)}/complete`, {
    method: "POST",
    body: { parts },
    signal,
  });
}

/** Cancels the upload and deletes the parts uploaded so far. */
export async function abortUpload(uploadId: string, signal?: AbortSignal) {
  await apiRequest(uploadPath(uploadId), { method: "DELETE", signal });
}
