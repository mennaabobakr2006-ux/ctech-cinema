import crypto from "crypto";
import { Router } from "express";
import { count, desc, eq, sql } from "drizzle-orm";
import { db } from "../../db/index.ts";
import {
  auditLogs,
  bookings,
  bookingSeats,
  branches,
  halls,
  movies,
  reportJobs,
  seats,
  showtimes,
  users,
} from "../../db/schema.ts";
import { ApiError, AuthRequest, requireAuth, requireRole } from "../middleware.ts";
import { broadcastEvent } from "../realtime.ts";
import {
  isTrustedImageUrl,
  uploadPosterToCloudinary,
  validateImageDataUrl,
} from "../cloudinary.ts";
import { sanitizeText } from "../security.ts";

async function processReportJob(jobId: number): Promise<void> {
  try {
    await db
      .update(reportJobs)
      .set({ status: "processing" })
      .where(eq(reportJobs.id, jobId));

    const rows = await db
      .select({
        bookingCode: bookings.bookingCode,
        movieTitle: movies.title,
        branchName: branches.name,
        experienceType: halls.experienceType,
        showTime: showtimes.showTime,
        totalPriceEgp: bookings.totalPriceEgp,
        status: bookings.status,
        createdAt: bookings.createdAt,
      })
      .from(bookings)
      .innerJoin(showtimes, eq(bookings.showtimeId, showtimes.id))
      .innerJoin(movies, eq(showtimes.movieId, movies.id))
      .innerJoin(halls, eq(showtimes.hallId, halls.id))
      .innerJoin(branches, eq(halls.branchId, branches.id))
      .orderBy(desc(bookings.createdAt));

    const confirmed = rows.filter((r) => r.status === "confirmed");
    const totalRevenue = confirmed.reduce((sum, r) => sum + r.totalPriceEgp, 0);

    const csvLines = [
      "BookingCode,Movie,Branch,Experience,Showtime,TotalEGP,Status,CreatedAt",
      ...rows.map(
        (r) =>
          `"${r.bookingCode}","${r.movieTitle.replace(/"/g, '""')}","${r.branchName}","${r.experienceType}","${r.showTime}",${r.totalPriceEgp},"${r.status}","${r.createdAt.toISOString()}"`
      ),
    ];

    const summary = {
      totalBookings: rows.length,
      confirmedBookings: confirmed.length,
      cancelledBookings: rows.length - confirmed.length,
      totalRevenueEgp: totalRevenue,
    };

    await db
      .update(reportJobs)
      .set({
        status: "completed",
        resultSummaryJson: JSON.stringify(summary),
        csvContent: csvLines.join("\n"),
        completedAt: new Date(),
      })
      .where(eq(reportJobs.id, jobId));

    broadcastEvent("job:completed", { jobId, status: "completed", summary });
  } catch (err) {
    console.error("Background report job failed:", err);
    await db
      .update(reportJobs)
      .set({ status: "failed", completedAt: new Date() })
      .where(eq(reportJobs.id, jobId));
  }
}

export function createAdminRouter(): Router {
  const router = Router();

  router.get(
    "/analytics",
    requireAuth,
    requireRole("staff", "super_admin"),
    async (_req, res, next) => {
      try {
        const [
          allBookings,
          activeSeatLocksCount,
          totalSeatsCount,
          revenueByBranch,
          revenueByMovie,
          recentAudits,
        ] = await Promise.all([
          db.select().from(bookings),
          db.select({ value: count() }).from(bookingSeats),
          db.select({ value: count() }).from(seats),
          db
            .select({
              branch: branches.name,
              revenue: sql<number>`COALESCE(SUM(${bookings.totalPriceEgp}), 0)::int`,
              count: count(),
            })
            .from(bookings)
            .innerJoin(showtimes, eq(bookings.showtimeId, showtimes.id))
            .innerJoin(halls, eq(showtimes.hallId, halls.id))
            .innerJoin(branches, eq(halls.branchId, branches.id))
            .where(eq(bookings.status, "confirmed"))
            .groupBy(branches.name),
          db
            .select({
              movie: movies.title,
              revenue: sql<number>`COALESCE(SUM(${bookings.totalPriceEgp}), 0)::int`,
              count: count(),
            })
            .from(bookings)
            .innerJoin(showtimes, eq(bookings.showtimeId, showtimes.id))
            .innerJoin(movies, eq(showtimes.movieId, movies.id))
            .where(eq(bookings.status, "confirmed"))
            .groupBy(movies.title)
            .orderBy(desc(sql`COALESCE(SUM(${bookings.totalPriceEgp}), 0)`)),
          db
            .select({
              id: auditLogs.id,
              action: auditLogs.action,
              entityType: auditLogs.entityType,
              details: auditLogs.details,
              createdAt: auditLogs.createdAt,
            })
            .from(auditLogs)
            .orderBy(desc(auditLogs.createdAt))
            .limit(8),
        ]);

        const confirmed = allBookings.filter((b) => b.status === "confirmed");
        const cancelled = allBookings.filter((b) => b.status === "cancelled");
        const totalRevenueEgp = confirmed.reduce((sum, b) => sum + b.totalPriceEgp, 0);
        const bookedSeats = Number(activeSeatLocksCount[0]?.value ?? 0);
        const totalHallSeats = Math.max(1, Number(totalSeatsCount[0]?.value ?? 1));

        res.json({
          kpis: {
            totalRevenueEgp,
            confirmedBookings: confirmed.length,
            cancelledBookings: cancelled.length,
            bookedSeats,
            occupancyRatePct: Number(((bookedSeats / (totalHallSeats * 4)) * 100).toFixed(1)),
          },
          revenueByBranch,
          revenueByMovie,
          recentAudits,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    "/reports",
    requireAuth,
    requireRole("staff", "super_admin"),
    async (req: AuthRequest, res, next) => {
      try {
        const jobType =
          req.body?.jobType === "hall_occupancy" ? "hall_occupancy" : "revenue_summary";

        const [job] = await db
          .insert(reportJobs)
          .values({
            requestedByUserId: req.authUser!.id,
            jobType,
            status: "queued",
            filtersJson: JSON.stringify({}),
          })
          .returning();

        setTimeout(() => {
          void processReportJob(job.id);
        }, 350);

        res.status(202).json({ job });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    "/reports",
    requireAuth,
    requireRole("staff", "super_admin"),
    async (_req, res, next) => {
      try {
        const jobs = await db
          .select({
            id: reportJobs.id,
            jobType: reportJobs.jobType,
            status: reportJobs.status,
            resultSummaryJson: reportJobs.resultSummaryJson,
            createdAt: reportJobs.createdAt,
            completedAt: reportJobs.completedAt,
          })
          .from(reportJobs)
          .orderBy(desc(reportJobs.createdAt))
          .limit(10);
        res.json({ jobs });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    "/reports/:id/download",
    requireAuth,
    requireRole("staff", "super_admin"),
    async (req, res, next) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) throw new ApiError(400, "Invalid report ID.");
        const [job] = await db.select().from(reportJobs).where(eq(reportJobs.id, id));
        if (!job || !job.csvContent) {
          throw new ApiError(404, "Report file is not ready or does not exist.");
        }
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="ctech-report-${job.id}.csv"`
        );
        res.send(job.csvContent);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    "/uploads",
    requireAuth,
    requireRole("staff", "super_admin"),
    async (req: AuthRequest, res, next) => {
      try {
        validateImageDataUrl(req.body?.dataUrl);
        const url = await uploadPosterToCloudinary(req.body.dataUrl);
        await db.insert(auditLogs).values({
          actorUserId: req.authUser!.id,
          action: "POSTER_UPLOADED",
          entityType: "upload",
          entityId: url.slice(-40),
          details: "Uploaded movie poster to cloud storage",
        });
        res.status(201).json({ url });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    "/movies",
    requireAuth,
    requireRole("staff", "super_admin"),
    async (req: AuthRequest, res, next) => {
      try {
        const title = sanitizeText(req.body?.title, 100);
        const duration = sanitizeText(req.body?.duration || "2h 0m", 20);
        const genres = sanitizeText(req.body?.genres || "Drama", 80);
        const language = sanitizeText(req.body?.language || "English", 40);
        const rating = sanitizeText(req.body?.rating || "PG-13", 15);
        const year = sanitizeText(req.body?.year || "2026", 10);
        const synopsis = sanitizeText(req.body?.synopsis, 400);
        const imageUrl = isTrustedImageUrl(req.body?.imageUrl) ? req.body.imageUrl : null;

        if (!title || !synopsis) {
          throw new ApiError(400, "Movie title and synopsis are required.", "VALIDATION_ERROR");
        }

        const slug =
          title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") +
          "-" +
          crypto.randomBytes(2).toString("hex");

        const created = await db.transaction(async (tx) => {
          const [movie] = await tx
            .insert(movies)
            .values({
              slug,
              title,
              duration,
              genres,
              language,
              rating,
              year,
              synopsis,
              imageUrl,
              artworkTheme: "espionage",
              status: "now_showing",
            })
            .returning();

          const allHalls = await tx.select().from(halls);
          const today = new Date().toISOString().slice(0, 10);
          const times = ["10:00 AM", "01:30 PM", "04:45 PM", "08:00 PM"];
          await tx.insert(showtimes).values(
            allHalls.flatMap((h) =>
              times.map((showTime) => ({
                movieId: movie.id,
                hallId: h.id,
                showTime,
                showDate: today,
              }))
            )
          );

          await tx.insert(auditLogs).values({
            actorUserId: req.authUser!.id,
            action: "MOVIE_ADDED",
            entityType: "movie",
            entityId: String(movie.id),
            details: `Added movie "${title}" across all halls`,
          });

          return movie;
        });

        broadcastEvent("catalog:updated", { movieId: created.id, title: created.title });
        res.status(201).json({ movie: created });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    "/users",
    requireAuth,
    requireRole("super_admin"),
    async (req, res, next) => {
      try {
        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
        const offset = (page - 1) * limit;

        const [{ total }] = await db.select({ total: count() }).from(users);
        const list = await db
          .select({
            id: users.id,
            fullName: users.fullName,
            email: users.email,
            role: users.role,
            createdAt: users.createdAt,
          })
          .from(users)
          .orderBy(users.id)
          .limit(limit)
          .offset(offset);

        res.json({
          users: list,
          pagination: {
            page,
            limit,
            total: Number(total),
            totalPages: Math.max(1, Math.ceil(Number(total) / limit)),
          },
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    "/users/:id/role",
    requireAuth,
    requireRole("super_admin"),
    async (req: AuthRequest, res, next) => {
      try {
        const targetId = Number(req.params.id);
        const newRole = req.body?.role;
        if (
          !Number.isInteger(targetId) ||
          (newRole !== "user" && newRole !== "staff" && newRole !== "super_admin")
        ) {
          throw new ApiError(400, "Invalid user ID or role.", "VALIDATION_ERROR");
        }

        if (targetId === req.authUser!.id && newRole !== "super_admin") {
          throw new ApiError(
            400,
            "Super Admin cannot demote their own active session.",
            "SELF_DEMOTION_BLOCKED"
          );
        }

        const [updated] = await db
          .update(users)
          .set({ role: newRole })
          .where(eq(users.id, targetId))
          .returning({
            id: users.id,
            fullName: users.fullName,
            email: users.email,
            role: users.role,
          });

        if (!updated) throw new ApiError(404, "User not found.", "NOT_FOUND");

        await db.insert(auditLogs).values({
          actorUserId: req.authUser!.id,
          action: "ROLE_UPDATED",
          entityType: "user",
          entityId: String(targetId),
          details: `Changed ${updated.email} role to ${newRole}`,
        });

        res.json({ user: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
