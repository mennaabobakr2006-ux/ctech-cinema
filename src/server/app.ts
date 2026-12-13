import cors from "cors";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { ensureDatabaseSeeded } from "../db/seed.ts";
import { ApiError, errorHandler } from "./middleware.ts";
import { createAdminRouter } from "./routes/admin.ts";
import { createAuthRouter } from "./routes/auth.ts";
import { createBookingsRouter } from "./routes/bookings.ts";
import { createCatalogRouter } from "./routes/catalog.ts";

export { attachWebSocketServer } from "./realtime.ts";

export function createApp(options: { disableRateLimit?: boolean } = {}) {
  const app = express();
  app.set("trust proxy", 1);

  const allowedOrigins = new Set<string>([
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ]);
  for (const origin of (process.env["APP_URL"] ?? "").split(",")) {
    const trimmed = origin.trim().replace(/\/$/, "");
    if (trimmed) allowedOrigins.add(trimmed);
  }

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(new ApiError(403, "Origin not permitted by CORS policy.", "CORS_DENIED"));
      },
      credentials: true,
    })
  );

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          "img-src": ["'self'", "data:", "https://res.cloudinary.com"],
          "connect-src": [
            "'self'",
            "ws:",
            "wss:",
            "https://identitytoolkit.googleapis.com",
            "https://securetoken.googleapis.com",
          ],
          "frame-src": ["'self'", "https://*.firebaseapp.com", "https://accounts.google.com"],
          "script-src": ["'self'", "'unsafe-inline'", "https://apis.google.com"],
        },
      },
      crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    })
  );

  // Poster uploads send a base64 data URL, so that one route gets a larger body limit.
  app.use("/api/v1/admin/uploads", express.json({ limit: "6mb" }));
  app.use(express.json({ limit: "256kb" }));

  if (!options.disableRateLimit) {
    const apiLimiter = rateLimit({
      windowMs: 60 * 1000,
      max: 180,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: { code: "RATE_LIMITED", message: "Too many requests. Try again shortly." } },
    });
    const authLimiter = rateLimit({
      windowMs: 60 * 1000,
      max: 30,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: { code: "RATE_LIMITED", message: "Too many auth attempts. Please wait." } },
    });
    app.use("/api/v1/", apiLimiter);
    app.use("/api/v1/auth/", authLimiter);
  }

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "ctech-cinema-api",
      version: "v1",
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // Seed initial catalog and demo accounts lazily on the first API request
  // In production seeding is explicit (`npm run db:seed`) unless AUTO_SEED=true.
  const lazySeed =
    process.env["NODE_ENV"] !== "production" || process.env["AUTO_SEED"] === "true";
  app.use("/api/v1", async (_req, _res, next) => {
    try {
      if (lazySeed) await ensureDatabaseSeeded();
      next();
    } catch (err) {
      next(err);
    }
  });

  app.use("/api/v1/auth", createAuthRouter());
  app.use("/api/v1", createCatalogRouter());
  app.use("/api/v1/bookings", createBookingsRouter());
  app.use("/api/v1/admin", createAdminRouter());

  app.use(errorHandler);
  return app;
}
