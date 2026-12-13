import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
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
  if (process.env["APP_URL"]) {
    allowedOrigins.add(process.env["APP_URL"]);
  }

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.has(origin) || origin.endsWith(".run.app")) {
          return callback(null, true);
        }
        return callback(new ApiError(403, "Origin not permitted by CORS policy.", "CORS_DENIED"));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: "256kb" }));

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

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
  app.use("/api/v1", async (_req, _res, next) => {
    try {
      await ensureDatabaseSeeded();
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
