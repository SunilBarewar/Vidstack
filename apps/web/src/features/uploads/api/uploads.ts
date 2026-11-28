import { apiRequest } from "@/lib/api";

/** One finished part of a multipart upload, as S3 names the fields. */
export interface UploadedPart {
  PartNumber: number;
  ETag: string;
  Size?: number;
}

/** S3 upload ids can contain characters that aren't safe in a URL path. */
const uploadPath = (uploadId: string) => `/uploads/${encodeURIComponent(uploadId)}`;

/** An upload that was started but never finished, as the server remembers it. */
export interface UnfinishedUpload {
  uploadId: string;
  key: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  /** `File.lastModified` of the file it was started from. `null` for older uploads. */
  lastModified: number | null;
  createdAt: string;
}

/**
 * Uploads this browser session finished or cancelled. The server list can still show them for
 * a moment (a cancel is still on its way), so they're left out of it.
 */
const endedUploadIds = new Set<string>();

/** Starts a multipart upload. The server picks the S3 key. */
export function createUpload(
  file: { filename: string; mimeType: string; size: number; lastModified?: number },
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
export async function completeUpload(
  uploadId: string,
  parts: { PartNumber: number; ETag: string }[],
  signal?: AbortSignal,
) {
  const result = await apiRequest<{ location?: string }>(`${uploadPath(uploadId)}/complete`, {
    method: "POST",
    body: { parts },
    signal,
  });
  endedUploadIds.add(uploadId);
  return result;
}

/** Cancels the upload and deletes the parts uploaded so far. */
export async function abortUpload(uploadId: string, signal?: AbortSignal) {
  // Hide it right away, even though the server is still processing the cancel.
  endedUploadIds.add(uploadId);
  try {
    await apiRequest(uploadPath(uploadId), { method: "DELETE", signal });
  } catch (error) {
    endedUploadIds.delete(uploadId);
    throw error;
  }
}

/** The account's unfinished uploads, newest first. */
export async function listUnfinishedUploads(signal?: AbortSignal): Promise<UnfinishedUpload[]> {
  const { uploads } = await apiRequest<{ uploads: UnfinishedUpload[] }>("/uploads/in-progress", {
    signal,
  });
  return uploads.filter((upload) => !endedUploadIds.has(upload.uploadId));
}
