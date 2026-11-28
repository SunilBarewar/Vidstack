import { db, type Prisma } from "@vidstack/database";
import { Router } from "express";
import { z } from "zod";
import { HttpError } from "@/errors";
import { requireAuth } from "@/middleware/require-auth";
import { sendSuccess } from "@/utils/response";
import { parse } from "@/utils/validation";
import { toPublicVideo } from "@/utils/video";

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(300).optional(),
});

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

  return router;
}
