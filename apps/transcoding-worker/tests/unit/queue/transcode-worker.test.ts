import { UnrecoverableError } from "bullmq";
import { describe, expect, it } from "vitest";
import { isFinalFailure } from "@/queue/transcode-worker";

const job = (attemptsMade: number, attempts?: number) => ({
  attemptsMade,
  opts: { attempts },
});

describe("isFinalFailure", () => {
  it("is false while attempts remain", () => {
    expect(isFinalFailure(job(1, 3), new Error("boom"))).toBe(false);
    expect(isFinalFailure(job(2, 3), new Error("boom"))).toBe(false);
  });

  it("is true once the attempts are used up", () => {
    expect(isFinalFailure(job(3, 3), new Error("boom"))).toBe(true);
  });

  it("is true straight away for an unrecoverable error", () => {
    expect(isFinalFailure(job(1, 3), new UnrecoverableError("no such video"))).toBe(true);
  });

  it("treats a job with no attempt setting as a single attempt", () => {
    expect(isFinalFailure(job(1), new Error("boom"))).toBe(true);
  });
});
