import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { HLS_MASTER_FILENAME, HLS_PLAYLIST_FILENAME, hlsVariantFolder } from "@vidstack/storage";
import { runFfmpeg } from "@/lib/ffmpeg";
import { buildHlsPackageArgs, buildMasterPlaylist, type HlsVariant } from "@/lib/hls";
import { AUDIO_KBPS } from "@/lib/renditions";
import type { TranscodedRendition } from "@/steps/transcode-video";

export interface PackagedVariant {
  height: number;
  width: number;
  /** The folder holding this size's playlist and segments. */
  dir: string;
}

export interface PackagedHls {
  /** The folder holding everything to upload, laid out as it will be in S3. */
  dir: string;
  masterPath: string;
  variants: PackagedVariant[];
}

/**
 * Cuts each MP4 into streaming segments and writes the master playlist that ties the sizes
 * together, all inside an `hls` folder in `workDir`. The MP4s are copied, not encoded again, so
 * this takes seconds even for a long video.
 */
export async function packageHls(
  renditions: TranscodedRendition[],
  workDir: string,
  durationSeconds: number,
  signal?: AbortSignal,
): Promise<PackagedHls> {
  const hlsDir = path.join(workDir, "hls");
  const variants: PackagedVariant[] = [];

  // One at a time, like the encodes: it is disk-bound work.
  for (const rendition of renditions) {
    const dir = path.join(hlsDir, hlsVariantFolder(rendition.height));
    await mkdir(dir, { recursive: true });
    await runFfmpeg(buildHlsPackageArgs(rendition.filePath, dir), { durationSeconds, signal });
    variants.push({ height: rendition.height, width: rendition.width, dir });
  }

  // The encode caps the video bitrate, so the cap plus the audio is the most a player needs.
  const listed: HlsVariant[] = renditions.map((rendition) => ({
    height: rendition.height,
    width: rendition.width,
    bandwidth: (rendition.maxVideoKbps + AUDIO_KBPS) * 1000,
    uri: `${hlsVariantFolder(rendition.height)}/${HLS_PLAYLIST_FILENAME}`,
  }));
  const masterPath = path.join(hlsDir, HLS_MASTER_FILENAME);
  await writeFile(masterPath, buildMasterPlaylist(listed));

  return { dir: hlsDir, masterPath, variants };
}
