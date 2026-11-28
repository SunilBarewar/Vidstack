import type { RequestHandler } from "express";
import { verifyToken } from "@/utils/auth/token";
import { HttpError } from "@/errors";

export const AUTH_COOKIE = "vidstack_session";

declare global {
  namespace Express {
    interface Request {
      /** The logged-in account's id. Set by `requireAuth`. */
      accountId?: string;
    }
  }
}

/** Rejects the request with a 401 unless it carries a valid auth cookie. */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const token: unknown = req.cookies?.[AUTH_COOKIE];
  const accountId = typeof token === "string" ? await verifyToken(token) : null;
  if (!accountId) {
    throw new HttpError(401, "Not logged in", "unauthenticated");
  }
  req.accountId = accountId;
  next();
};
