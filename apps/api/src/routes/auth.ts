import { db, Prisma } from "@vidstack/database";
import { Router, type CookieOptions, type Response } from "express";
import { z } from "zod";
import { env } from "@/config/env";
import { hashPassword, verifyPassword } from "@/utils/auth/password";
import { signToken } from "@/utils/auth/token";
import { sendSuccess } from "@/utils/response";
import { HttpError } from "@/errors";
import { createRateLimit } from "@/middleware/rate-limit";
import { AUTH_COOKIE, requireAuth } from "@/middleware/require-auth";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address").max(254));

const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be at most 128 characters"),
});

const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required").max(128),
});

/** The account fields that are safe to send to clients. Never includes the password. */
const publicAccount = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.AccountSelect;

function parse<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new HttpError(
      400,
      "Some fields are invalid",
      "validation_error",
      z.flattenError(result.error),
    );
  }
  return result.data;
}

// Hashed once, then checked against when an email isn't found, so login takes
// the same time whether or not an account exists.
let dummyHash: Promise<string> | undefined;

export function authRouter(): Router {
  const router = Router();

  const cookieOptions: CookieOptions = {
    httpOnly: true,
    // HTTPS only in production.
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  };

  async function startSession(res: Response, accountId: string): Promise<void> {
    const token = await signToken(accountId);
    res.cookie(AUTH_COOKIE, token, {
      ...cookieOptions,
      maxAge: env.AUTH_TOKEN_TTL_SECONDS * 1000,
    });
  }

  // Stricter than the global limit, to slow down password guessing.
  const credentialsLimit = createRateLimit(env.AUTH_RATE_LIMIT_MAX);

  router.post("/register", credentialsLimit, async (req, res) => {
    const input = parse(registerSchema, req.body);

    try {
      const account = await db.account.create({
        data: { ...input, password: await hashPassword(input.password) },
        select: publicAccount,
      });
      await startSession(res, account.id);
      sendSuccess(res, { status: 201, message: "Account created", data: { account } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new HttpError(409, "An account with this email already exists", "email_taken");
      }
      throw error;
    }
  });

  router.post("/login", credentialsLimit, async (req, res) => {
    const input = parse(loginSchema, req.body);

    const account = await db.account.findUnique({ where: { email: input.email } });
    const valid = account
      ? await verifyPassword(input.password, account.password)
      : await verifyPassword(input.password, await (dummyHash ??= hashPassword("dummy-password")));

    if (!account || !valid) {
      throw new HttpError(401, "Incorrect email or password", "invalid_credentials");
    }

    await startSession(res, account.id);
    const { password: _password, ...publicFields } = account;
    sendSuccess(res, { message: "Logged in", data: { account: publicFields } });
  });

  router.post("/logout", (_req, res) => {
    res.clearCookie(AUTH_COOKIE, cookieOptions);
    sendSuccess(res, { message: "Logged out", data: null });
  });

  router.get("/me", requireAuth, async (req, res) => {
    const account = await db.account.findUnique({
      where: { id: req.accountId },
      select: publicAccount,
    });
    if (!account) {
      // The token is valid but the account was deleted.
      res.clearCookie(AUTH_COOKIE, cookieOptions);
      throw new HttpError(401, "Not logged in", "unauthenticated");
    }
    sendSuccess(res, { message: "Current account", data: { account } });
  });

  return router;
}
