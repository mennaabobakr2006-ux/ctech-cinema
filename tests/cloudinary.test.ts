import { describe, expect, it } from "vitest";
import { isTrustedImageUrl, validateImageDataUrl } from "../src/server/cloudinary.ts";

const png = "data:image/png;base64,iVBORw0KGgo=";

describe("poster upload validation", () => {
  it("accepts small PNG data URLs", () => {
    expect(validateImageDataUrl(png).mime).toBe("image/png");
  });
  it("rejects non-image and SVG payloads", () => {
    expect(() => validateImageDataUrl("data:text/html;base64,PGI+")).toThrow();
    expect(() => validateImageDataUrl("data:image/svg+xml;base64,PHN2Zz4=")).toThrow();
    expect(() => validateImageDataUrl(123)).toThrow();
  });
  it("rejects images over 4MB", () => {
    const big = "data:image/png;base64," + "A".repeat(6 * 1024 * 1024);
    expect(() => validateImageDataUrl(big)).toThrow(/4MB/);
  });
  it("only trusts Cloudinary HTTPS URLs for stored posters", () => {
    expect(isTrustedImageUrl("https://res.cloudinary.com/demo/image/upload/x.png")).toBe(true);
    expect(isTrustedImageUrl("http://res.cloudinary.com/x.png")).toBe(false);
    expect(isTrustedImageUrl("javascript:alert(1)")).toBe(false);
  });
});
