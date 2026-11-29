import { db } from "@vidstack/database";
import { buildHlsMasterKey, buildHlsPlaylistKey, buildHlsVariantPrefix } from "@vidstack/storage";
import { Router, type Response } from "express";
import { z } from "zod";
import { HttpError } from "@/errors";
import { PLAYBACK_SESSION_SECONDS, verifyPlaybackToken } from "@/lib/playback-token";
import { readTextObject, signPlaybackUrl } from "@/lib/storage";
import { rewriteMasterPlaylist, rewriteVariantPlaylist } from "@/utils/hls-playlist";
import { parse } from "@/utils/validation";

const PLAYLIST_TYPE = "application/vnd.apple.mpegurl";

const paramsSchema = z.object({
  id: z.string().min(1).max(100),
  // A size's folder, such as "720p".
  variant: z
    .string()
    .regex(/^\d{1,5}p$/)
    .optional(),
});
const querySchema = z.object({ token: z.string().min(1).max(2000) });

/**
 * The playlists a player streams from. They are public routes: the token in the address is the
 * only credential, and it was handed out only after the viewer was checked. Everything here is
 * limited to the one video the token names.
 */
export function hlsRouter(): Router {
  const router = Router();

  /** Checks the token, then finds the video's ready sizes. Both failures are one 401 or 404. */
  async function openVideo(reqParams: unknown, reqQuery: unknown) {
    const { id, variant } = parse(paramsSchema, reqParams);
    const { token } = parse(querySchema, reqQuery);

    if ((await verifyPlaybackToken(token)) !== id) {
      throw new HttpError(401, "This playback link is invalid or has expired.", "invalid_playback");
    }
    const video = await db.video.findUnique({
      where: { id },
      include: { renditions: { where: { format: "HLS" } } },
    });
    if (!video || video.status !== "READY" || video.renditions.length === 0) {
      throw new HttpError(404, "Video not found", "video_not_found");
    }
    return { video, token, variant };
  }

  /** The playlist links hold a token and expire, so nothing should keep a copy. */
  function sendPlaylist(res: Response, body: string) {
    res.setHeader("Content-Type", PLAYLIST_TYPE);
    res.setHeader("Cache-Control", "private, no-store");
    res.send(body);
  }

  // The playlist a player opens first. It lists the sizes, each pointing at the route below.
  router.get("/:id/master.m3u8", async (req, res) => {
    const { video, token } = await openVideo(req.params, req.query);

    const text = await readTextObject(buildHlsMasterKey(video.accountId, video.id));
    if (text === null) throw new HttpError(404, "Video not found", "video_not_found");

    // Relative, so the player resolves each one against this playlist's own address.
    sendPlaylist(
      res,
      rewriteMasterPlaylist(
        text,
        (height) => `${height}p/index.m3u8?token=${encodeURIComponent(token)}`,
      ),
    );
  });

  // One size's playlist. Each segment in it becomes a temporary link straight to S3.
  router.get("/:id/:variant/index.m3u8", async (req, res) => {
    const { video, variant } = await openVideo(req.params, req.query);
    const height = Number.parseInt(variant ?? "", 10);

    // Only sizes that were really made, so the path can't be used to ask for anything else.
    if (!video.renditions.some((rendition) => rendition.height === height)) {
      throw new HttpError(404, "Video not found", "video_not_found");
    }
    const text = await readTextObject(buildHlsPlaylistKey(video.accountId, video.id, height));
    if (text === null) throw new HttpError(404, "Video not found", "video_not_found");

    const prefix = buildHlsVariantPrefix(video.accountId, video.id, height);
    sendPlaylist(
      res,
      await rewriteVariantPlaylist(text, (name) =>
        signPlaybackUrl(`${prefix}${name}`, "video/mp2t", PLAYBACK_SESSION_SECONDS),
      ),
    );
  });

  return router;
}
