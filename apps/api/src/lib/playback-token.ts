import { jwtVerify, SignJWT } from "jose";
import { env } from "@/config/env";

const ALGORITHM = "HS256";
const AUDIENCE = "vidstack:playback";

/**
 * How long a playback token, and the links inside the playlists it unlocks, work. A viewer may
 * pause for a while, and a player asks for a playlist again when it switches size, so this covers
 * a long film and a long pause rather than just the first minute.
 */
export const PLAYBACK_SESSION_SECONDS = 6 * 60 * 60;

/**
 * The key for playback tokens. It is derived from the secret but not the same as the sign-in key,
 * so a playback token can never pass as a sign-in token, or the other way round.
 */
const key = () => new TextEncoder().encode(`${env.JWT_SECRET}:playback`);

/**
 * Signs a token that lets whoever holds it stream one video. It is handed out only after the
 * caller has been checked, such as the owner or a website the owner allowed, and it is the only
 * thing the playlist routes check. It names the video, so it can't be used for another one.
 */
export async function signPlaybackToken(videoId: string): Promise<string> {
  return new SignJWT()
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(videoId)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${PLAYBACK_SESSION_SECONDS}s`)
    .sign(key());
}

/** Returns the video id from a valid playback token, or `null` if it is invalid or expired. */
export async function verifyPlaybackToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, key(), {
      algorithms: [ALGORITHM],
      audience: AUDIENCE,
    });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}
