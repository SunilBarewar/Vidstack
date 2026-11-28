import { describe, expect, it } from "vitest";
import { signToken, verifyToken } from "@/utils/auth/token";
import { setEnv } from "../../../helpers/env";

describe("auth tokens", () => {
  it("round-trips the account id", async () => {
    const token = await signToken("account-1");
    await expect(verifyToken(token)).resolves.toBe("account-1");
  });

  it("rejects a token signed with another secret", async () => {
    const token = await signToken("account-1");
    setEnv({ JWT_SECRET: "a-different-secret-that-is-at-least-32-chars" });
    await expect(verifyToken(token)).resolves.toBeNull();
  });

  it("rejects an expired token", async () => {
    setEnv({ AUTH_TOKEN_TTL_SECONDS: -1 });
    const token = await signToken("account-1");
    await expect(verifyToken(token)).resolves.toBeNull();
  });

  it("rejects garbage", async () => {
    await expect(verifyToken("not.a.token")).resolves.toBeNull();
  });
});
