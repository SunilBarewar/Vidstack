import { jwtVerify, SignJWT } from "jose";
import { env } from "@/config/env";

const ALGORITHM = "HS256";

/** Signs a token that identifies an account. */
export async function signToken(accountId: string): Promise<string> {
  return new SignJWT()
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(accountId)
    .setIssuedAt()
    .setExpirationTime(`${env.AUTH_TOKEN_TTL_SECONDS}s`)
    .sign(new TextEncoder().encode(env.JWT_SECRET));
}

/** Returns the account id from a valid token, or `null` if it is invalid or expired. */
export async function verifyToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(env.JWT_SECRET), {
      algorithms: [ALGORITHM],
    });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}
