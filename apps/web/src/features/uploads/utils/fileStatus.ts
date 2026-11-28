import type { Body, Meta, UppyFile } from "@uppy/core";

export type FileStatus = "queued" | "uploading" | "paused" | "complete" | "failed";

type AnyUppyFile = UppyFile<Meta, Body>;

/** Collapses Uppy's per-file fields into the one status the UI shows. */
export function fileStatus(file: AnyUppyFile): FileStatus {
  if (file.error) return "failed";
  if (file.progress.uploadComplete) return "complete";
  if (file.isPaused) return "paused";
  if (file.progress.uploadStarted) return "uploading";
  return "queued";
}

export function bytesUploaded(file: AnyUppyFile): number {
  return file.progress.bytesUploaded || 0;
}
