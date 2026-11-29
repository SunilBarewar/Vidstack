import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { signPlaybackToken, verifyPlaybackToken } from "@/lib/playback-token";
import { signToken, verifyToken } from "@/utils/auth/token";

describe("playback tokens", () => {
  it("carry the video id they were made for", async () => {
    expect(await verifyPlaybackToken(await signPlaybackToken("video-1"))).toBe("video-1");
  });

  it("are rejected when they are garbage or have been changed", async () => {
    const token = await signPlaybackToken("video-1");
    expect(await verifyPlaybackToken("not-a-token")).toBeNull();
    expect(await verifyPlaybackToken("")).toBeNull();
    expect(await verifyPlaybackToken(`${token.slice(0, -2)}xx`)).toBeNull();
  });

  it("are rejected once they have expired", async () => {
    const expired = await new SignJWT()
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("video-1")
      .setAudience("vidstack:playback")
      .setIssuedAt(Math.floor(Date.now() / 1000) - 100)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 10)
      .sign(new TextEncoder().encode("test-secret-that-is-at-least-32-characters-long:playback"));
    expect(await verifyPlaybackToken(expired)).toBeNull();
  });

  it("can't be used as a sign-in token, and a sign-in token can't be used as one", async () => {
    expect(await verifyToken(await signPlaybackToken("video-1"))).toBeNull();
    expect(await verifyPlaybackToken(await signToken("account-1"))).toBeNull();
  });
});
