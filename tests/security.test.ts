import { describe, expect, it } from "vitest";
import { hashPasswordScrypt } from "../src/db/seed.ts";
import {
  parseCookieHeader,
  sanitizeText,
  signJwt,
  verifyJwt,
  verifyScryptPassword,
} from "../src/server/security.ts";

describe("Security Utilities", () => {
  it("hashes and verifies passwords with scrypt timing-safe comparison", () => {
    const hash = hashPasswordScrypt("StrongPass#2026");
    expect(hash).toContain(":");
    expect(verifyScryptPassword("StrongPass#2026", hash)).toBe(true);
    expect(verifyScryptPassword("WrongPass", hash)).toBe(false);
  });

  it("signs and verifies valid JWT payloads", () => {
    const token = signJwt(
      {
        sub: 42,
        uid: "u-42",
        email: "test@ctech.com",
        role: "staff",
        type: "access",
      },
      120
    );
    const decoded = verifyJwt(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.sub).toBe(42);
    expect(decoded?.role).toBe("staff");
  });

  it("rejects tampered JWT signatures", () => {
    const token = signJwt(
      {
        sub: 1,
        uid: "u-1",
        email: "user@ctech.com",
        role: "user",
        type: "access",
      },
      120
    );
    const parts = token.split(".");
    const tampered = `${parts[0]}.${parts[1]}.tamperedSignature`;
    expect(verifyJwt(tampered)).toBeNull();
  });

  it("rejects expired JWT tokens", () => {
    const expired = signJwt(
      {
        sub: 1,
        uid: "u-1",
        email: "user@ctech.com",
        role: "user",
        type: "access",
      },
      -10
    );
    expect(verifyJwt(expired)).toBeNull();
  });

  it("sanitizes XSS angle brackets and control characters", () => {
    const dirty = '  <script>alert("xss")</script>\nHello  ';
    expect(sanitizeText(dirty)).toBe('scriptalert("xss")/script Hello');
  });

  it("parses HTTP cookie headers accurately", () => {
    const parsed = parseCookieHeader("ctech_refresh=abc.def.ghi; theme=dark");
    expect(parsed["ctech_refresh"]).toBe("abc.def.ghi");
    expect(parsed["theme"]).toBe("dark");
  });
});
