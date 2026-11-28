import type { UnfinishedUpload } from "@/features/uploads/api/uploads";

/** An unfinished upload plus how much of it S3 has already stored. */
export interface ResumableUpload extends UnfinishedUpload {
  savedBytes: number;
}

/**
 * Finds the unfinished upload that was started from this same file, or `undefined`.
 *
 * Browsers can't hand back the file after a refresh, so the person picks it again and we
 * recognise it by name, size and last-modified time. All three must match: name and size alone
 * would mistake an edited video for the one that was half uploaded. Uploads that never
 * recorded a last-modified time are never matched. If several match, the one with the most
 * already saved wins, then the newest.
 */
export function findMatchingUpload(
  uploads: ResumableUpload[],
  file: { name: string; size: number; lastModified: number },
): ResumableUpload | undefined {
  return uploads
    .filter(
      (upload) =>
        upload.filename === file.name &&
        upload.sizeBytes === file.size &&
        upload.lastModified !== null &&
        upload.lastModified === file.lastModified,
    )
    .toSorted(
      (a, b) => b.savedBytes - a.savedBytes || Date.parse(b.createdAt) - Date.parse(a.createdAt),
    )[0];
}
