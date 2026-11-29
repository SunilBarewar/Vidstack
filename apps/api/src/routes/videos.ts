import { db, type Prisma } from "@vidstack/database";
import { Router } from "express";
import { z } from "zod";
import { HttpError } from "@/errors";
import { buildPlayback, playbackInclude } from "@/lib/playback";
import { deleteVideoFiles } from "@/lib/storage";
import { requireAuth } from "@/middleware/require-auth";
import { sendSuccess } from "@/utils/response";
import { parse } from "@/utils/validation";
import { toPublicVideo } from "@/utils/video";

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(300).optional(),
});

const updateBodySchema = z.object({ visibility: z.enum(["PRIVATE", "PUBLIC"]) });

const videoParamsSchema = z.object({ id: z.string().min(1).max(100) });

/** What a cursor holds: where the previous page ended, in the list's sort order. */
const cursorSchema = z.object({ c: z.iso.datetime(), i: z.string().min(1) });

function encodeCursor(video: { createdAt: Date; id: string }): string {
  const payload = { c: video.createdAt.toISOString(), i: video.id };
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function decodeCursor(cursor: string): { createdAt: Date; id: string } {
  try {
    const { c, i } = cursorSchema.parse(JSON.parse(Buffer.from(cursor, "base64url").toString()));
    return { createdAt: new Date(c), id: i };
  } catch {
    throw new HttpError(400, "Invalid cursor", "invalid_cursor");
  }
}

export function videosRouter(): Router {
  const router = Router();

  router.use(requireAuth);

  // Lists the account's videos, newest first. Cancelled uploads aren't videos, so they're left
  // out. Pages are keyed on (createdAt, id) rather than offsets, so a video added while
  // someone is scrolling doesn't shift the next page. The cursor holds no account data: the
  // query is always limited to the signed-in account.
  router.get("/", async (req, res) => {
    const { limit, cursor } = parse(listQuerySchema, req.query);
    const after = cursor ? decodeCursor(cursor) : undefined;

    const where: Prisma.VideoWhereInput = {
      accountId: req.accountId!,
      status: { not: "ABORTED" },
      ...(after && {
        OR: [
          { createdAt: { lt: after.createdAt } },
          { createdAt: after.createdAt, id: { lt: after.id } },
        ],
      }),
    };

    // One extra row tells us whether there's another page.
    const rows = await db.video.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
    const page = rows.slice(0, limit);
    const last = page.at(-1);

    sendSuccess(res, {
      message: "Videos",
      data: {
        videos: page.map(toPublicVideo),
        nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
      },
    });
  });

  // Where to stream a video from: one temporary link per converted version, largest first. Only
  // the owner can ask, and only once the video is ready. The bucket itself stays private.
  router.get("/:id/playback", async (req, res) => {
    const { id } = parse(videoParamsSchema, req.params);
    const video = await db.video.findUnique({ where: { id }, include: playbackInclude });

    if (!video || video.accountId !== req.accountId || video.status === "ABORTED") {
      throw new HttpError(404, "Video not found", "video_not_found");
    }

    sendSuccess(res, { message: "Playback", data: await buildPlayback(video) });
  });

  // Changes who can watch a video. Making it public lets anyone watch it through the embed player
  // on a website the account allows; making it private takes that away again.
  router.patch("/:id", async (req, res) => {
    const { id } = parse(videoParamsSchema, req.params);
    const { visibility } = parse(updateBodySchema, req.body);

    const video = await db.video.findUnique({ where: { id } });
    if (!video || video.accountId !== req.accountId || video.status === "ABORTED") {
      throw new HttpError(404, "Video not found", "video_not_found");
    }

    const updated = await db.video.update({ where: { id }, data: { visibility } });
    sendSuccess(res, { message: "Video updated", data: toPublicVideo(updated) });
  });

  // Deletes a video: its files in S3 first, then its record (and, with it, its renditions). Files
  // go first so a failure leaves a video the person can see and try deleting again, instead of
  // files nobody can find. Running it twice is harmless.
  router.delete("/:id", async (req, res) => {
    const { id } = parse(videoParamsSchema, req.params);
    const video = await db.video.findUnique({ where: { id } });

    // Another account's video, and a cancelled upload (which isn't a video), look like no video.
    if (!video || video.accountId !== req.accountId || video.status === "ABORTED") {
      throw new HttpError(404, "Video not found", "video_not_found");
    }
    if (video.status === "UPLOADING") {
      throw new HttpError(
        409,
        "This upload isn't finished yet. Cancel it instead.",
        "upload_in_progress",
      );
    }
    // The worker is writing this video's files right now, so deleting would leave them behind.
    if (video.status === "PROCESSING") {
      throw new HttpError(
        409,
        "This video is being processed. Try again when it's done.",
        "video_processing",
      );
    }

    await deleteVideoFiles(video);
    await db.video.deleteMany({ where: { id } });

    sendSuccess(res, { message: "Video deleted", data: { id } });
  });

  return router;
}
