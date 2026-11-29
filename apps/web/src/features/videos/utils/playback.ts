import type { PlaybackSource } from "@/features/videos/api/videos";

/** The size to start with: big enough to look good, small enough to start quickly. */
const PREFERRED_HEIGHT = 720;

/**
 * Picks the version to play. That's the largest one up to 720p, or the smallest one if all are
 * bigger. `sources` is the API's list, largest first. Later, adaptive streaming will make this
 * choice for the viewer.
 */
export function pickSource(sources: PlaybackSource[]): PlaybackSource | undefined {
  return sources.find((source) => source.height <= PREFERRED_HEIGHT) ?? sources.at(-1);
}
