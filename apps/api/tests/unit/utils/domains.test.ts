import { describe, expect, it } from "vitest";
import { isOriginAllowed, normalizeDomain } from "@/utils/domains";

describe("normalizeDomain", () => {
  it.each([
    ["example.com", "example.com"],
    ["  Example.COM  ", "example.com"],
    ["https://www.example.com/some/page?x=1#top", "www.example.com"],
    ["http://localhost:5173", "localhost"],
    ["shop.example.co.uk.", "shop.example.co.uk"],
    ["*.example.com", "*.example.com"],
  ])("turns %j into %j", (input, expected) => {
    expect(normalizeDomain(input)).toBe(expected);
  });

  it.each([
    "",
    "   ",
    "not a domain",
    "exa mple.com",
    "-bad.com",
    "a..b.com",
    "*",
    "*.",
    "*example.com",
  ])("rejects %j", (input) => {
    expect(normalizeDomain(input)).toBeNull();
  });
});

describe("isOriginAllowed", () => {
  it("allows an exact host and nothing else", () => {
    expect(isOriginAllowed(["example.com"], "https://example.com")).toBe(true);
    expect(isOriginAllowed(["example.com"], "https://example.com:8443")).toBe(true);
    expect(isOriginAllowed(["example.com"], "https://www.example.com")).toBe(false);
    expect(isOriginAllowed(["example.com"], "https://evil-example.com")).toBe(false);
    expect(isOriginAllowed(["example.com"], "https://example.com.evil.io")).toBe(false);
  });

  it("allows subdomains for a wildcard, but not the bare domain", () => {
    expect(isOriginAllowed(["*.example.com"], "https://shop.example.com")).toBe(true);
    expect(isOriginAllowed(["*.example.com"], "https://a.b.example.com")).toBe(true);
    expect(isOriginAllowed(["*.example.com"], "https://example.com")).toBe(false);
    expect(isOriginAllowed(["*.example.com"], "https://badexample.com")).toBe(false);
  });

  it("allows nothing when the list is empty", () => {
    expect(isOriginAllowed([], "https://example.com")).toBe(false);
  });

  it("rejects anything that isn't an address", () => {
    expect(isOriginAllowed(["example.com"], "")).toBe(false);
    expect(isOriginAllowed(["example.com"], "null")).toBe(false);
    expect(isOriginAllowed(["example.com"], "example.com")).toBe(false);
  });
});
