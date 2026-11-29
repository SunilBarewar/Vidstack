import { useCallback, useEffect, useRef, useState } from "react";
import {
  deleteVideo,
  listVideos,
  setVideoVisibility,
  type Video,
  type VideoVisibility,
} from "@/features/videos/api/videos";

type Phase = "loading" | "ready" | "error";
type MoreState = "idle" | "loading" | "error";

/**
 * The account's videos, loaded a page at a time. `loadMore` adds the next page; `retry` tries
 * the first page again after it failed; `remove` deletes one.
 */
export function useVideos() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [more, setMore] = useState<MoreState>("idle");
  const controllerRef = useRef<AbortController | null>(null);

  /** Loads the first page, replacing any request still in flight. */
  const loadFirst = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    try {
      const page = await listVideos({}, controller.signal);
      if (controller.signal.aborted) return;
      setVideos(page.videos);
      setNextCursor(page.nextCursor);
      setPhase("ready");
    } catch {
      if (!controller.signal.aborted) setPhase("error");
    }
  }, []);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- Fetch on mount: `loadFirst` only sets state after its await, never synchronously.
    void loadFirst();
    return () => controllerRef.current?.abort();
  }, [loadFirst]);

  const retry = useCallback(() => {
    setPhase("loading");
    void loadFirst();
  }, [loadFirst]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || more === "loading") return;
    setMore("loading");
    try {
      const page = await listVideos({ cursor: nextCursor }, controllerRef.current?.signal);
      setVideos((prev) => {
        // A video could appear on two pages if one was added meanwhile. Show it once.
        const seen = new Set(prev.map((video) => video.id));
        return [...prev, ...page.videos.filter((video) => !seen.has(video.id))];
      });
      setNextCursor(page.nextCursor);
      setMore("idle");
    } catch {
      setMore("error");
    }
  }, [nextCursor, more]);

  /**
   * Deletes a video on the server and then takes it off the list. Throws if the server refuses, so
   * the caller can say why and leave the video where it is.
   */
  const remove = useCallback(async (id: string) => {
    await deleteVideo(id);
    setVideos((prev) => prev.filter((video) => video.id !== id));
  }, []);

  /** Changes who can watch a video. Throws if the server refuses, leaving the video as it was. */
  const changeVisibility = useCallback(async (id: string, visibility: VideoVisibility) => {
    const updated = await setVideoVisibility(id, visibility);
    setVideos((prev) => prev.map((video) => (video.id === id ? updated : video)));
  }, []);

  return {
    videos,
    phase,
    hasMore: nextCursor !== null,
    more,
    loadMore,
    retry,
    remove,
    changeVisibility,
  };
}
