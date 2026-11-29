import { describe, expect, it } from "vitest";
import { parseProgressSeconds } from "@/lib/ffmpeg";

describe("parseProgressSeconds", () => {
  it("converts microseconds to seconds", () => {
    expect(parseProgressSeconds("out_time_us=2500000")).toBe(2.5);
    expect(parseProgressSeconds("out_time_us=0")).toBe(0);
  });

  it("ignores every other line, including ffmpeg's N/A and negative start values", () => {
    for (const line of ["frame=10", "progress=continue", "out_time_us=N/A", "out_time_us=-1000"]) {
      expect(parseProgressSeconds(line)).toBeUndefined();
    }
  });
});
