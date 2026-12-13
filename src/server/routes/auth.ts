import crypto from "crypto";
import express, { Router } from "express";
import { eq } from "drizzle-orm";
import { db } from "../../db/index.ts";
import { users } from "../../db/schema.ts";
import { hashPasswordScrypt } from "../../db/seed.ts";
import { adminAuth } from "../../lib/firebase-admin.ts";
import { ApiError, AuthRequest, requireAuth } from "../middleware.ts";
import { revokedRefreshJtis } from "../realtime.ts";
import {
  parseCookieHeader,
  sanitizeText,
  signJwt,
  UserRole,
  verifyJwt,
  verifyScryptPassword,
} from "../security.ts";

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;

function setRefreshCookie(res: express.Response, refreshToken: string): void {
  res.cookie("ctech_refresh", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/api/v1/auth",
    maxAge: REFRESH_TTL_SECONDS * 1000,
  });
}

function clearRefreshCookie(res: express.Response): void {
  res.clearCookie("ctech_refresh", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/api/v1/auth",
  });
}

function isSameOriginRequest(req: express.Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  if (!host) return true;
  try {
    const originHost = new URL(origin).host;
    return originHost === host || req.headers["x-requested-with"] === "CtechApp";
  } catch {
    return false;
  }
}

function issueTokenPair(user: {
  id: number;
  uid: string;
  email: string;
  role: UserRole;
}) {
  const accessToken = signJwt(
    { sub: user.id, uid: user.uid, email: user.email, role: user.role, type: "access" },
    ACCESS_TTL_SECONDS
  );
  const refreshToken = signJwt(
    { sub: user.id, uid: user.uid, email: user.email, role: user.role, type: "refresh" },
    REFRESH_TTL_SECONDS
  );
  return { accessToken, refreshToken };
}

export function createAuthRouter(): Router {
  const router = Router();

  router.post("/register", async (req, res, next) => {
    try {
      const fullName = sanitizeText(req.body?.fullName, 80);
      const email = sanitizeText(req.body?.email, 120).toLowerCase();
      const password = typeof req.body?.password === "string" ? req.body.password : "";

      if (fullName.length < 2 || !email.includes("@") || password.length < 6) {
        throw new ApiError(
          400,
          "Provide a valid name (min 2 chars), email, and password (min 6 chars).",
          "VALIDATION_ERROR"
        );
      }

      const [existing] = await db.select().from(users).where(eq(users.email, email));
      if (existing) {
        throw new ApiError(409, "An account with this email already exists.", "EMAIL_EXISTS");
      }

      const [created] = await db
        .insert(users)
        .values({
          uid: `local-${crypto.randomUUID()}`,
          fullName,
          email,
          passwordHash: hashPasswordScrypt(password),
          role: "user",
        })
        .returning();

      const { accessToken, refreshToken } = issueTokenPair({
        id: created.id,
        uid: created.uid,
        email: created.email,
        role: "user",
      });

      setRefreshCookie(res, refreshToken);
      res.status(201).json({
        accessToken,
        user: {
          id: created.id,
          uid: created.uid,
          fullName: created.fullName,
          email: created.email,
          role: created.role,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post("/login", async (req, res, next) => {
    try {
      const email = sanitizeText(req.body?.email, 120).toLowerCase();
      const password = typeof req.body?.password === "string" ? req.body.password : "";

      if (!email || !password) {
        throw new ApiError(400, "Email and password are required.", "VALIDATION_ERROR");
      }

      const [user] = await db.select().from(users).where(eq(users.email, email));
      if (!user || !user.passwordHash || !verifyScryptPassword(password, user.passwordHash)) {
        throw new ApiError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
      }

      const role = user.role as UserRole;
      const { accessToken, refreshToken } = issueTokenPair({
        id: user.id,
        uid: user.uid,
        email: user.email,
        role,
      });

      setRefreshCookie(res, refreshToken);
      res.json({
        accessToken,
        user: {
          id: user.id,
          uid: user.uid,
          fullName: user.fullName,
          email: user.email,
          role,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post("/refresh", async (req, res, next) => {
    try {
      if (!isSameOriginRequest(req)) {
        throw new ApiError(403, "CSRF origin check failed.", "CSRF_ERROR");
      }
      const cookies = parseCookieHeader(req.headers.cookie);
      const refreshCookie = cookies["ctech_refresh"];
      if (!refreshCookie) {
        throw new ApiError(401, "No active refresh session.", "NO_REFRESH_TOKEN");
      }

      const payload = verifyJwt(refreshCookie);
      if (!payload || payload.type !== "refresh" || revokedRefreshJtis.has(payload.jti)) {
        clearRefreshCookie(res);
        throw new ApiError(401, "Refresh session expired or rotated.", "INVALID_REFRESH");
      }

      // Rotate refresh token so old ones can't be replayed
      revokedRefreshJtis.add(payload.jti);

      const [user] = await db.select().from(users).where(eq(users.id, payload.sub));
      if (!user) {
        clearRefreshCookie(res);
        throw new ApiError(401, "Account no longer exists.", "INVALID_USER");
      }

      const role = user.role as UserRole;
      const { accessToken, refreshToken } = issueTokenPair({
        id: user.id,
        uid: user.uid,
        email: user.email,
        role,
      });

      setRefreshCookie(res, refreshToken);
      res.json({
        accessToken,
        user: {
          id: user.id,
          uid: user.uid,
          fullName: user.fullName,
          email: user.email,
          role,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post("/logout", (req, res) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    if (cookies["ctech_refresh"]) {
      const payload = verifyJwt(cookies["ctech_refresh"]);
      if (payload) revokedRefreshJtis.add(payload.jti);
    }
    clearRefreshCookie(res);
    res.json({ message: "Signed out." });
  });

  router.post("/firebase-sync", async (req, res, next) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        throw new ApiError(401, "Missing Firebase Bearer token.", "UNAUTHORIZED");
      }
      const token = authHeader.slice("Bearer ".length).trim();
      const decoded = await adminAuth.verifyIdToken(token);
      const email = (decoded.email || `${decoded.uid}@firebase.ctech.com`).toLowerCase();
      const fullName = sanitizeText(decoded.name || email.split("@")[0], 80);

      const [upserted] = await db
        .insert(users)
        .values({
          uid: decoded.uid,
          email,
          fullName,
          role: "user",
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email, fullName },
        })
        .returning();

      res.json({
        user: {
          id: upserted.id,
          uid: upserted.uid,
          fullName: upserted.fullName,
          email: upserted.email,
          role: upserted.role,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get("/me", requireAuth, (req: AuthRequest, res) => {
    res.json({ user: req.authUser });
  });

  return router;
}
