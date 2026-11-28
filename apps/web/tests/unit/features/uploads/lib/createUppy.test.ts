import { describe, expect, it } from "vitest";
import { partBytes, partSize } from "@/features/uploads/lib/createUppy";

const MiB = 1024 ** 2;

describe("partSize", () => {
  it("uses S3's 5 MiB minimum for ordinary files", () => {
    expect(partSize(60 * MiB)).toBe(5 * MiB);
  });

  it("grows parts so a file never needs more than 10,000 of them", () => {
    const size = 100 * 1024 ** 3;
    expect(partSize(size)).toBe(Math.ceil(size / 10_000));
    expect(Math.ceil(size / partSize(size))).toBeLessThanOrEqual(10_000);
  });
});

describe("partBytes", () => {
  it("gives full-size parts, then a smaller last part", () => {
    const size = 12 * MiB;
    expect(partBytes(size, 1)).toBe(5 * MiB);
    expect(partBytes(size, 2)).toBe(5 * MiB);
    expect(partBytes(size, 3)).toBe(2 * MiB);
  });

  it("adds up to the file size", () => {
    const size = 23 * MiB + 123;
    const parts = Math.ceil(size / partSize(size));
    let total = 0;
    for (let n = 1; n <= parts; n++) total += partBytes(size, n);
    expect(total).toBe(size);
  });

  it("is zero past the end of the file", () => {
    expect(partBytes(6 * MiB, 3)).toBe(0);
  });
});
