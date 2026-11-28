import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import {
  abortUpload,
  listParts,
  listUnfinishedUploads,
  type UnfinishedUpload,
} from "@/features/uploads/api/uploads";
import type { ResumableUpload } from "@/features/uploads/utils/matchUpload";

/** Looks up how much of an upload S3 holds. `null` when S3 has dropped the upload. */
async function withSavedBytes(
  upload: UnfinishedUpload,
  signal: AbortSignal,
): Promise<ResumableUpload | null> {
  try {
    const parts = await listParts(upload.uploadId, signal);
    return { ...upload, savedBytes: parts.reduce((sum, part) => sum + (part.Size ?? 0), 0) };
  } catch (error) {
    if (error instanceof ApiError && error.code === "upload_not_found") {
      // S3 no longer has it (for example a bucket lifecycle rule deleted it). Mark the
      // leftover record cancelled so it stops being listed. Failing to is harmless.
      abortUpload(upload.uploadId).catch(() => {});
    }
    return null;
  }
}

/**
 * The person's unfinished uploads, each with how much is already saved, so picking the same
 * file again can continue it. Uploads S3 has lost, or that can't be checked right now, are
 * left out. Loads once; call `refresh` after an upload ends to load again.
 */
export function useUnfinishedUploads() {
  const [uploads, setUploads] = useState<ResumableUpload[]>([]);
  const [loading, setLoading] = useState(true);
  const controllerRef = useRef<AbortController | null>(null);

  /** Fetches the list, replacing any request still in flight. */
  const load = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    try {
      const list = await listUnfinishedUploads(controller.signal);
      const checked = await Promise.all(list.map((u) => withSavedBytes(u, controller.signal)));
      if (controller.signal.aborted) return;
      setUploads(checked.filter((u) => u !== null));
    } catch {
      // Not being able to list them just means no "continue" offer.
    }
    if (!controller.signal.aborted) setLoading(false);
  }, []);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- Fetch on mount: `load` only sets state after its awaits, never synchronously.
    void load();
    return () => controllerRef.current?.abort();
  }, [load]);

  /** Loads the list again, for after an upload finished or was cancelled. */
  const refresh = useCallback(() => {
    // Clear first, so a finished upload from before can't be matched to the next file.
    setUploads([]);
    setLoading(true);
    void load();
  }, [load]);

  /** Cancels an unfinished upload and deletes the parts saved so far. */
  const discard = useCallback(async (uploadId: string) => {
    await abortUpload(uploadId);
    setUploads((prev) => prev.filter((u) => u.uploadId !== uploadId));
  }, []);

  return { uploads, loading, refresh, discard };
}
