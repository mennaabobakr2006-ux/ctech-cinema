
import crypto from "crypto";

export type UserRole = "super_admin" | "staff" | "user";

export interface JwtPayload {
  sub: number;
  uid: string;
  email: string;
  role: UserRole;
  type: "access" | "refresh";
  jti: string;
  iat: number;
  exp: number;
}

// Require a stable secret in production.
const configuredSecret = process.env["JWT_SECRET"];

if (
  process.env["NODE_ENV"] === "production" &&
  (!configuredSecret || configuredSecret.length < 32)
) {
  throw new Error("JWT_SECRET must be at least 32 characters in production.");
}

const SESSION_SECRET =
  configuredSecret && configuredSecret.length >= 32
    ? configuredSecret
    : crypto.randomBytes(32).toString("hex");

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): string {
  const padLength = (4 - (input.length % 4)) % 4;
  const normalized =
    input.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat(padLength);
  return Buffer.from(normalized, "base64").toString("utf8");
}

export function signJwt(
  payload: Omit<JwtPayload, "iat" | "exp" | "jti">,
  ttlSeconds: number
): string {
  const now = Math.floor(Date.now() / 1000);

  const fullPayload: JwtPayload = {
    ...payload,
    jti: crypto.randomBytes(8).toString("hex"),
    iat: now,
    exp: now + ttlSeconds,
  };

  const header = base64UrlEncode(
    JSON.stringify({ alg: "HS256", typ: "JWT" })
  );

  const body = base64UrlEncode(JSON.stringify(fullPayload));

  const signature = base64UrlEncode(
    crypto
      .createHmac("sha256", SESSION_SECRET)
      .update(`${header}.${body}`)
      .digest()
  );

  return `${header}.${body}.${signature}`;
}

export function verifyJwt(token: string): JwtPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [header, body, sig] = parts;

  const expectedSig = base64UrlEncode(
    crypto
      .createHmac("sha256", SESSION_SECRET)
      .update(`${header}.${body}`)
      .digest()
  );

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);

  if (
    sigBuf.length !== expBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(body)) as JwtPayload;
    const now = Math.floor(Date.now() / 1000);

    if (!parsed.exp || parsed.exp < now) return null;

    return parsed;
  } catch {
    return null;
  }
}

export function verifyScryptPassword(
  password: string,
  storedHash: string
): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;

  const [salt, keyHex] = parts;

  try {
    const derived = crypto.scryptSync(password, salt, 32);
    const stored = Buffer.from(keyHex, "hex");

    if (derived.length !== stored.length) return false;

    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

export function sanitizeText(value: unknown, maxLen = 300): string {
  if (typeof value !== "string") return "";

  return value
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function parseCookieHeader(
  cookieHeader: string | undefined
): Record<string, string> {
  if (!cookieHeader) return {};

  const result: Record<string, string> = {};

  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;

    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();

    if (key) result[key] = decodeURIComponent(val);
  }

  return result;
}
