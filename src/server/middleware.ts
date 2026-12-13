import type { NextFunction, Request, Response } from "express";
import { eq } from "drizzle-orm";
import { db } from "../db/index.ts";
import { users } from "../db/schema.ts";
import { adminAuth } from "../lib/firebase-admin.ts";
import { UserRole, verifyJwt } from "./security.ts";

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

export class ApiError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, message: string, code = "API_ERROR") {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export async function resolveAuthUser(req: Request): Promise<AuthenticatedUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) return null;

  // Try local JWT first, then fall back to Firebase Google ID tokens
  const jwtPayload = verifyJwt(token);
  if (jwtPayload && jwtPayload.type === "access") {
    const [dbUser] = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
      })
      .from(users)
      .where(eq(users.id, jwtPayload.sub));

    if (!dbUser) return null;
    return {
      ...dbUser,
      role: dbUser.role as UserRole,
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || `${decoded.uid}@firebase.ctech.com`).toLowerCase();
    const displayName = decoded.name || email.split("@")[0];

    const [existing] = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid));

    if (existing) {
      return {
        id: existing.id,
        uid: existing.uid,
        email: existing.email,
        fullName: existing.fullName,
        role: existing.role as UserRole,
      };
    }

    // Upsert Firebase user atomically
    const [upserted] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        fullName: displayName,
        role: "user",
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, fullName: displayName },
      })
      .returning();

    return {
      id: upserted.id,
      uid: upserted.uid,
      email: upserted.email,
      fullName: upserted.fullName,
      role: upserted.role as UserRole,
    };
  } catch {
    return null;
  }
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await resolveAuthUser(req);
    if (!user) {
      res.status(401).json({
        error: { code: "UNAUTHORIZED", message: "Authentication required. Please sign in." },
      });
      return;
    }
    req.authUser = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({
        error: { code: "UNAUTHORIZED", message: "Authentication required." },
      });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error: {
          code: "FORBIDDEN",
          message: `Access denied. Requires role: ${allowedRoles.join(" or ")}.`,
        },
      });
      return;
    }
    next();
  };
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      error: { code: err.code, message: err.message },
    });
    return;
  }
  console.error("Unhandled server error:", err);
  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected server error occurred. Please try again.",
    },
  });
}
