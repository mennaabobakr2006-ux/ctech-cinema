import { Router } from "express";
import { and, eq } from "drizzle-orm";
import { db } from "../../db/index.ts";
import {
  bookingSeats,
  branches,
  halls,
  movies,
  reminders,
  seats,
  showtimes,
  snacks,
} from "../../db/schema.ts";
import { ApiError, AuthRequest, requireAuth } from "../middleware.ts";
import { activeSeatHolds, broadcastEvent } from "../realtime.ts";
import { sanitizeText } from "../security.ts";

export async function findShowtimeContext(
  movieTitle: string,
  time: string,
  branchName: string,
  experience: string
) {
  const [movie] = await db.select().from(movies).where(eq(movies.title, movieTitle));
  const [branch] = await db.select().from(branches).where(eq(branches.name, branchName));
  if (!movie || !branch) {
    throw new ApiError(404, "Movie or branch not found.", "NOT_FOUND");
  }

  const [hall] = await db
    .select()
    .from(halls)
    .where(and(eq(halls.branchId, branch.id), eq(halls.experienceType, experience)));
  if (!hall) {
    throw new ApiError(404, "Hall experience not found.", "NOT_FOUND");
  }

  const [showtime] = await db
    .select()
    .from(showtimes)
    .where(
      and(
        eq(showtimes.movieId, movie.id),
        eq(showtimes.hallId, hall.id),
        eq(showtimes.showTime, time)
      )
    );
  if (!showtime) {
    throw new ApiError(404, "Showtime not found.", "NOT_FOUND");
  }

  return { movie, branch, hall, showtime };
}

export function createCatalogRouter(): Router {
  const router = Router();

  router.get("/catalog", async (_req, res, next) => {
    try {
      const [allMovies, allBranches, allHalls, allSnacks] = await Promise.all([
        db.select().from(movies).orderBy(movies.id),
        db.select().from(branches).orderBy(branches.id),
        db.select().from(halls).orderBy(halls.id),
        db.select().from(snacks).orderBy(snacks.id),
      ]);

      res.json({
        movies: allMovies,
        branches: allBranches,
        halls: allHalls,
        snacks: allSnacks,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get("/seats", async (req, res, next) => {
    try {
      const movieTitle = sanitizeText(req.query.movie, 120);
      const time = sanitizeText(req.query.time, 30);
      const branchName = sanitizeText(req.query.location || "Cairo", 40);
      const experience = sanitizeText(req.query.experience || "Standard", 40);

      if (!movieTitle || !time) {
        throw new ApiError(400, "movie and time query parameters are required.", "VALIDATION_ERROR");
      }

      const { hall, showtime } = await findShowtimeContext(
        movieTitle,
        time,
        branchName,
        experience
      );

      const [hallSeats, bookedSeatRows] = await Promise.all([
        db.select().from(seats).where(eq(seats.hallId, hall.id)).orderBy(seats.id),
        db
          .select({ seatId: bookingSeats.seatId })
          .from(bookingSeats)
          .where(eq(bookingSeats.showtimeId, showtime.id)),
      ]);

      const bookedSet = new Set(bookedSeatRows.map((b) => b.seatId));
      const now = Date.now();
      const holdKey = `${movieTitle}|${time}|${branchName}|${experience}`;
      const heldSet = new Set<number>();

      for (const [key, entry] of activeSeatHolds.entries()) {
        if (entry.expiresAt < now) {
          activeSeatHolds.delete(key);
        } else if (entry.key === holdKey) {
          heldSet.add(entry.seatId);
        }
      }

      res.json({
        showtimeId: showtime.id,
        priceEgp: hall.priceEgp,
        seats: hallSeats.map((s) => ({
          seatId: s.id,
          seatNumber: s.seatNumber,
          status: bookedSet.has(s.id)
            ? "booked"
            : heldSet.has(s.id)
            ? "held"
            : "available",
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post("/seats/hold", requireAuth, (req: AuthRequest, res, next) => {
    try {
      const movie = sanitizeText(req.body?.movie, 120);
      const time = sanitizeText(req.body?.time, 30);
      const location = sanitizeText(req.body?.location || "Cairo", 40);
      const experience = sanitizeText(req.body?.experience || "Standard", 40);
      const seatId = Number(req.body?.seatId);
      const action = req.body?.action === "release" ? "release" : "hold";

      if (!movie || !time || !Number.isInteger(seatId)) {
        throw new ApiError(400, "Invalid seat hold parameters.", "VALIDATION_ERROR");
      }

      const holdKey = `${movie}|${time}|${location}|${experience}`;
      const entryKey = `${holdKey}|${seatId}`;

      if (action === "release") {
        activeSeatHolds.delete(entryKey);
      } else {
        activeSeatHolds.set(entryKey, {
          key: holdKey,
          seatId,
          userId: req.authUser!.id,
          expiresAt: Date.now() + 2 * 60 * 1000,
        });
      }

      broadcastEvent("seat:hold_changed", {
        movie,
        time,
        location,
        experience,
        seatId,
        action,
        userId: req.authUser!.id,
      });

      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get("/reminders", requireAuth, async (req: AuthRequest, res, next) => {
    try {
      const rows = await db
        .select({ title: movies.title })
        .from(reminders)
        .innerJoin(movies, eq(reminders.movieId, movies.id))
        .where(eq(reminders.userId, req.authUser!.id));
      res.json({ reminders: rows.map((r) => r.title) });
    } catch (err) {
      next(err);
    }
  });

  router.post("/reminders", requireAuth, async (req: AuthRequest, res, next) => {
    try {
      const title = sanitizeText(req.body?.title, 120);
      if (!title) throw new ApiError(400, "Movie title is required.", "VALIDATION_ERROR");

      const [movie] = await db.select().from(movies).where(eq(movies.title, title));
      if (!movie) throw new ApiError(404, "Movie not found.", "NOT_FOUND");

      const [existing] = await db
        .select()
        .from(reminders)
        .where(
          and(
            eq(reminders.userId, req.authUser!.id),
            eq(reminders.movieId, movie.id)
          )
        );

      let subscribed = false;
      if (existing) {
        await db.delete(reminders).where(eq(reminders.id, existing.id));
      } else {
        await db.insert(reminders).values({
          userId: req.authUser!.id,
          movieId: movie.id,
        });
        subscribed = true;
      }

      const updated = await db
        .select({ title: movies.title })
        .from(reminders)
        .innerJoin(movies, eq(reminders.movieId, movies.id))
        .where(eq(reminders.userId, req.authUser!.id));

      res.json({ reminders: updated.map((r) => r.title), subscribed });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
