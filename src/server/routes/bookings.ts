import crypto from "crypto";
import { Router } from "express";
import { and, count, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { db } from "../../db/index.ts";
import {
  auditLogs,
  bookings,
  bookingSeats,
  bookingSnacks,
  branches,
  halls,
  movies,
  seats,
  showtimes,
  snacks,
  users,
} from "../../db/schema.ts";
import { ApiError, AuthRequest, requireAuth } from "../middleware.ts";
import { activeSeatHolds, broadcastEvent } from "../realtime.ts";
import { sanitizeText } from "../security.ts";
import { findShowtimeContext } from "./catalog.ts";

export function createBookingsRouter(): Router {
  const router = Router();

  router.post("/", requireAuth, async (req: AuthRequest, res, next) => {
    try {
      const movieTitle = sanitizeText(req.body?.movie, 120);
      const time = sanitizeText(req.body?.time, 30);
      const branchName = sanitizeText(req.body?.location || "Cairo", 40);
      const experience = sanitizeText(req.body?.experience || "Standard", 40);
      const paymentMethod = sanitizeText(req.body?.paymentMethod || "Card", 40);
      const rawSeatIds: unknown[] = Array.isArray(req.body?.seatIds) ? req.body.seatIds : [];
      const rawSnackNames: unknown[] = Array.isArray(req.body?.snacks) ? req.body.snacks : [];

      const seatIds = [...new Set(rawSeatIds.map(Number))].filter(
        (id) => Number.isInteger(id) && id > 0
      );
      if (!movieTitle || !time || seatIds.length === 0) {
        throw new ApiError(400, "Movie, showtime, and at least one seat are required.", "VALIDATION_ERROR");
      }

      const { hall, showtime } = await findShowtimeContext(
        movieTitle,
        time,
        branchName,
        experience
      );

      const selectedSeats = await db
        .select()
        .from(seats)
        .where(and(eq(seats.hallId, hall.id), inArray(seats.id, seatIds)));

      if (selectedSeats.length !== seatIds.length) {
        throw new ApiError(400, "One or more seats do not belong to this hall.", "INVALID_SEATS");
      }

      const cleanSnackNames = rawSnackNames.map((n) => sanitizeText(n, 80)).filter(Boolean);
      const selectedSnacks =
        cleanSnackNames.length > 0
          ? await db.select().from(snacks).where(inArray(snacks.name, cleanSnackNames))
          : [];

      const seatsTotal = selectedSeats.length * hall.priceEgp;
      const snacksTotal = selectedSnacks.reduce((sum, item) => sum + item.priceEgp, 0);
      const totalPriceEgp = seatsTotal + snacksTotal;
      const bookingCode = "CT-" + crypto.randomBytes(3).toString("hex").toUpperCase();

      const createdBooking = await db.transaction(async (tx) => {
        const existingLocks = await tx
          .select()
          .from(bookingSeats)
          .where(
            and(
              eq(bookingSeats.showtimeId, showtime.id),
              inArray(bookingSeats.seatId, seatIds)
            )
          );

        if (existingLocks.length > 0) {
          throw new ApiError(
            409,
            "One or more selected seats were just booked by another guest.",
            "SEAT_CONFLICT"
          );
        }

        const [bk] = await tx
          .insert(bookings)
          .values({
            bookingCode,
            userId: req.authUser!.id,
            showtimeId: showtime.id,
            totalPriceEgp,
            paymentMethod,
            paymentStatus: "paid",
            status: "confirmed",
          })
          .returning();

        for (const s of selectedSeats) {
          await tx.insert(bookingSeats).values({
            bookingId: bk.id,
            showtimeId: showtime.id,
            seatId: s.id,
            priceEgp: hall.priceEgp,
          });
        }

        for (const sn of selectedSnacks) {
          await tx.insert(bookingSnacks).values({
            bookingId: bk.id,
            snackId: sn.id,
            quantity: 1,
            unitPriceEgp: sn.priceEgp,
          });
        }

        await tx.insert(auditLogs).values({
          actorUserId: req.authUser!.id,
          action: "BOOKING_CREATED",
          entityType: "booking",
          entityId: String(bk.id),
          details: `${bookingCode}: ${selectedSeats.map((s) => s.seatNumber).join(", ")} for ${movieTitle} (${branchName} ${experience})`,
        });

        return bk;
      });

      const holdKey = `${movieTitle}|${time}|${branchName}|${experience}`;
      for (const sId of seatIds) {
        activeSeatHolds.delete(`${holdKey}|${sId}`);
      }

      broadcastEvent("seat:booked", {
        movie: movieTitle,
        time,
        location: branchName,
        experience,
        seatIds,
      });
      broadcastEvent("dashboard:updated", { type: "booking_created", bookingCode });

      res.status(201).json({
        bookingId: createdBooking.id,
        bookingCode,
        seats: selectedSeats.map((s) => s.seatNumber),
        movie: movieTitle,
        time,
        location: branchName,
        experience,
        snacks: selectedSnacks.map((s) => s.name),
        totalPrice: totalPriceEgp,
        paymentMethod,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get("/", requireAuth, async (req: AuthRequest, res, next) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
      const offset = (page - 1) * limit;
      const statusFilter = sanitizeText(req.query.status, 20);
      const branchFilter = sanitizeText(req.query.branch, 40);
      const searchFilter = sanitizeText(req.query.search, 80);
      const scope = req.query.scope === "all" ? "all" : "mine";

      const isStaffOrAdmin =
        req.authUser!.role === "staff" || req.authUser!.role === "super_admin";

      const conditions = [];
      if (scope !== "all" || !isStaffOrAdmin) {
        conditions.push(eq(bookings.userId, req.authUser!.id));
      }
      if (statusFilter === "confirmed" || statusFilter === "cancelled") {
        conditions.push(eq(bookings.status, statusFilter));
      }
      if (branchFilter && branchFilter !== "All") {
        conditions.push(eq(branches.name, branchFilter));
      }
      if (searchFilter) {
        conditions.push(
          or(
            ilike(bookings.bookingCode, `%${searchFilter}%`),
            ilike(movies.title, `%${searchFilter}%`),
            ilike(users.email, `%${searchFilter}%`)
          )
        );
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [{ total }] = await db
        .select({ total: count() })
        .from(bookings)
        .innerJoin(users, eq(bookings.userId, users.id))
        .innerJoin(showtimes, eq(bookings.showtimeId, showtimes.id))
        .innerJoin(movies, eq(showtimes.movieId, movies.id))
        .innerJoin(halls, eq(showtimes.hallId, halls.id))
        .innerJoin(branches, eq(halls.branchId, branches.id))
        .where(whereClause);

      const rows = await db
        .select({
          bookingId: bookings.id,
          bookingCode: bookings.bookingCode,
          userId: bookings.userId,
          customerName: users.fullName,
          customerEmail: users.email,
          movieTitle: movies.title,
          showTime: showtimes.showTime,
          location: branches.name,
          experience: halls.experienceType,
          totalPrice: bookings.totalPriceEgp,
          paymentMethod: bookings.paymentMethod,
          paymentStatus: bookings.paymentStatus,
          status: bookings.status,
          createdAt: bookings.createdAt,
        })
        .from(bookings)
        .innerJoin(users, eq(bookings.userId, users.id))
        .innerJoin(showtimes, eq(bookings.showtimeId, showtimes.id))
        .innerJoin(movies, eq(showtimes.movieId, movies.id))
        .innerJoin(halls, eq(showtimes.hallId, halls.id))
        .innerJoin(branches, eq(halls.branchId, branches.id))
        .where(whereClause)
        .orderBy(desc(bookings.createdAt))
        .limit(limit)
        .offset(offset);

      const bookingIds = rows.map((r) => r.bookingId);
      const seatRows =
        bookingIds.length > 0
          ? await db
              .select({
                bookingId: bookingSeats.bookingId,
                seatNumber: seats.seatNumber,
              })
              .from(bookingSeats)
              .innerJoin(seats, eq(bookingSeats.seatId, seats.id))
              .where(inArray(bookingSeats.bookingId, bookingIds))
          : [];

      const snackRows =
        bookingIds.length > 0
          ? await db
              .select({
                bookingId: bookingSnacks.bookingId,
                snackName: snacks.name,
              })
              .from(bookingSnacks)
              .innerJoin(snacks, eq(bookingSnacks.snackId, snacks.id))
              .where(inArray(bookingSnacks.bookingId, bookingIds))
          : [];

      const items = rows.map((r) => ({
        ...r,
        seats: seatRows.filter((s) => s.bookingId === r.bookingId).map((s) => s.seatNumber),
        snacks: snackRows.filter((sn) => sn.bookingId === r.bookingId).map((sn) => sn.snackName),
      }));

      res.json({
        items,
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
  });

  router.patch("/:id/cancel", requireAuth, async (req: AuthRequest, res, next) => {
    try {
      const bookingId = Number(req.params.id);
      if (!Number.isInteger(bookingId)) {
        throw new ApiError(400, "Invalid booking ID.", "VALIDATION_ERROR");
      }

      const [target] = await db
        .select({
          id: bookings.id,
          userId: bookings.userId,
          bookingCode: bookings.bookingCode,
          status: bookings.status,
          showtimeId: bookings.showtimeId,
          movieTitle: movies.title,
          showTime: showtimes.showTime,
          branchName: branches.name,
          experience: halls.experienceType,
        })
        .from(bookings)
        .innerJoin(showtimes, eq(bookings.showtimeId, showtimes.id))
        .innerJoin(movies, eq(showtimes.movieId, movies.id))
        .innerJoin(halls, eq(showtimes.hallId, halls.id))
        .innerJoin(branches, eq(halls.branchId, branches.id))
        .where(eq(bookings.id, bookingId));

      if (!target) {
        throw new ApiError(404, "Booking not found.", "NOT_FOUND");
      }

      const isPrivileged =
        req.authUser!.role === "staff" || req.authUser!.role === "super_admin";
      if (target.userId !== req.authUser!.id && !isPrivileged) {
        throw new ApiError(403, "You can only cancel your own bookings.", "FORBIDDEN");
      }

      if (target.status === "cancelled") {
        throw new ApiError(400, "Booking is already cancelled.", "ALREADY_CANCELLED");
      }

      const releasedSeats = await db.transaction(async (tx) => {
        const seatLocks = await tx
          .select({ seatId: bookingSeats.seatId })
          .from(bookingSeats)
          .where(eq(bookingSeats.bookingId, bookingId));

        await tx.delete(bookingSeats).where(eq(bookingSeats.bookingId, bookingId));
        await tx
          .update(bookings)
          .set({ status: "cancelled", paymentStatus: "refunded" })
          .where(eq(bookings.id, bookingId));

        await tx.insert(auditLogs).values({
          actorUserId: req.authUser!.id,
          action: "BOOKING_CANCELLED",
          entityType: "booking",
          entityId: String(bookingId),
          details: `Cancelled ${target.bookingCode} (${target.movieTitle}) and released ${seatLocks.length} seat(s)`,
        });

        return seatLocks.map((s) => s.seatId);
      });

      broadcastEvent("seat:released", {
        movie: target.movieTitle,
        time: target.showTime,
        location: target.branchName,
        experience: target.experience,
        seatIds: releasedSeats,
      });
      broadcastEvent("dashboard:updated", { type: "booking_cancelled", bookingId });

      res.json({ message: "Booking cancelled and seats released.", bookingId });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
