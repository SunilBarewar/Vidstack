import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import type { VideoModel } from "@vidstack/database";
import {
  buildHlsMasterKey,
  buildHlsPlaylistKey,
  buildHlsVariantPrefix,
  HLS_PLAYLIST_FILENAME,
} from "@vidstack/storage";
import { uploadFile } from "@/lib/upload-file";
import type { PackagedHls } from "@/steps/package-hls";

export interface UploadedVariant {
  height: number;
  width: number;
  /** Where this size's playlist is in S3. */
  playlistKey: string;
  /** The total size of its playlist and segments. */
  sizeBytes: number;
}

export interface UploadedOutputs {
  /** Where the master playlist is in S3. */
  masterKey: string;
  variants: UploadedVariant[];
}

/** How many files go up at once. A video has hundreds of small segments, so one at a time is slow. */
const UPLOAD_CONCURRENCY = 6;

const PLAYLIST_TYPE = "application/vnd.apple.mpegurl";
const SEGMENT_TYPE = "video/mp2t";

interface FileToUpload {
  filePath: string;
  key: string;
  contentType: string;
}

/** Runs `task` for every item, at most `limit` at a time, and stops starting new ones after a failure. */
async function runPool<T>(items: T[], limit: number, task: (item: T) => Promise<void>) {
  let next = 0;
  let failure: { error: unknown } | undefined;

  const worker = async () => {
    while (!failure) {
      const item = items[next++];
      if (item === undefined) return;
      try {
        await task(item);
      } catch (error) {
        failure ??= { error };
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  if (failure) throw failure.error;
}

/**
 * Uploads what the transcoder made to S3: every segment, then each size's playlist, then the
 * master playlist last. Playlists go last so a playlist never points at a segment that isn't
 * there yet.
 */
export async function uploadOutputs(
  video: Pick<VideoModel, "id" | "accountId">,
  hls: PackagedHls,
  signal?: AbortSignal,
): Promise<UploadedOutputs> {
  const segments: FileToUpload[] = [];
  const playlists: FileToUpload[] = [];
  const variants: UploadedVariant[] = [];

  for (const variant of hls.variants) {
    const prefix = buildHlsVariantPrefix(video.accountId, video.id, variant.height);
    let sizeBytes = 0;

    for (const name of (await readdir(variant.dir)).toSorted()) {
      const filePath = path.join(variant.dir, name);
      sizeBytes += (await stat(filePath)).size;
      const isPlaylist = name === HLS_PLAYLIST_FILENAME;
      (isPlaylist ? playlists : segments).push({
        filePath,
        key: `${prefix}${name}`,
        contentType: isPlaylist ? PLAYLIST_TYPE : SEGMENT_TYPE,
      });
    }

    variants.push({
      height: variant.height,
      width: variant.width,
      playlistKey: buildHlsPlaylistKey(video.accountId, video.id, variant.height),
      sizeBytes,
    });
  }

  const upload = ({ filePath, key, contentType }: FileToUpload) =>
    uploadFile(filePath, key, contentType, signal);

  await runPool(segments, UPLOAD_CONCURRENCY, upload);
  await runPool(playlists, UPLOAD_CONCURRENCY, upload);
  const masterKey = buildHlsMasterKey(video.accountId, video.id);
  await uploadFile(hls.masterPath, masterKey, PLAYLIST_TYPE, signal);

  return { masterKey, variants };
}
