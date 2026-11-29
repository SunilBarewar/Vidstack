import os from "node:os";
import { describe, expect, it } from "vitest";
import { assertDiskSpace, DISK_SPACE_FACTOR, requiredDiskBytes } from "@/lib/disk-space";

describe("requiredDiskBytes", () => {
  it("is a multiple of the source size, for numbers and bigints alike", () => {
    expect(requiredDiskBytes(1000)).toBe(1000 * DISK_SPACE_FACTOR);
    expect(requiredDiskBytes(10n * 1024n ** 3n)).toBe(10 * 1024 ** 3 * DISK_SPACE_FACTOR);
  });
});

describe("assertDiskSpace", () => {
  it("passes when the disk has the space", async () => {
    await expect(assertDiskSpace(os.tmpdir(), 1024)).resolves.toBeUndefined();
  });

  it("throws a clear, retryable error when it doesn't", async () => {
    // Far more than any disk has.
    const error = await assertDiskSpace(os.tmpdir(), 1024 ** 6).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/not enough disk space in .*MiB free.*MiB needed/);
  });
});
