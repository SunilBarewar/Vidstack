import { describe, expect, it } from "vitest";
import { formatBytes, formatDateTime, formatDuration } from "@/lib/format";

describe("formatBytes", () => {
  it.each([
    [0, "0 B"],
    [512, "512 B"],
    [1536, "1.5 KB"],
    [8.13 * 1024 ** 2, "8.13 MB"],
    [10 * 1024 ** 3, "10 GB"],
  ])("formats %d as %s", (bytes, expected) => {
    expect(formatBytes(bytes)).toBe(expected);
  });
});

describe("formatDuration", () => {
  it.each([
    [45, "45s"],
    [125, "2m 5s"],
    [3720, "1h 2m"],
  ])("formats %d seconds as %s", (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});

describe("formatDateTime", () => {
  it("includes the date and the time", () => {
    // The exact text follows the viewer's language and time zone, so only check its parts.
    const text = formatDateTime("2026-11-28T18:30:00.000Z");
    expect(text).toMatch(/2026/);
    expect(text).toMatch(/\d{1,2}:\d{2}/);
  });
});
