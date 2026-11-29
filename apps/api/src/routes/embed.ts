import { db } from "@vidstack/database";
import { Router } from "express";
import { z } from "zod";
import { HttpError } from "@/errors";
import { buildPlayback, playbackInclude } from "@/lib/playback";
import { isOriginAllowed } from "@/utils/domains";
import { sendSuccess } from "@/utils/response";
import { parse } from "@/utils/validation";

const paramsSchema = z.object({ id: z.string().min(1).max(100) });
const querySchema = z.object({
  // The website the embed player is shown on. Missing when the player is opened on its own.
  parent: z.string().max(2000).optional(),
});

/** Public routes: anyone can call them, so each one checks the video is shared. */
export function embedRouter(): Router {
  const router = Router();

  // Where the embed player streams a public video from. A private video looks like it doesn't
  // exist. When the player is on someone else's website, that website must be one the owner
  // allowed. The player reports the website itself, so this keeps honest pages in line rather
  // than stopping someone who calls the API directly: a public video is public.
  router.get("/:id/playback", async (req, res) => {
    const { id } = parse(paramsSchema, req.params);
    const { parent } = parse(querySchema, req.query);

    const video = await db.video.findUnique({
      where: { id },
      include: { ...playbackInclude, account: { select: { embedDomains: true } } },
    });
    if (!video || video.visibility !== "PUBLIC" || video.status === "ABORTED") {
      throw new HttpError(404, "Video not found", "video_not_found");
    }
    if (parent !== undefined && !isOriginAllowed(video.account.embedDomains, parent)) {
      throw new HttpError(
        403,
        "This website isn't allowed to show this video.",
        "embed_not_allowed",
      );
    }

    sendSuccess(res, { message: "Playback", data: await buildPlayback(video) });
  });

  return router;
}
