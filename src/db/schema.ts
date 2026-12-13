import { relations } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    uid: text("uid").notNull().unique(),
    fullName: text("full_name").notNull(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash"),
    role: text("role").notNull().default("user"), // 'super_admin' | 'staff' | 'user'
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("idx_users_role").on(table.role)]
);

export const branches = pgTable("branches", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  address: text("address").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const halls = pgTable(
  "halls",
  {
    id: serial("id").primaryKey(),
    branchId: integer("branch_id")
      .references(() => branches.id, { onDelete: "cascade" })
      .notNull(),
    name: text("name").notNull(),
    experienceType: text("experience_type").notNull(), // 'Standard' | 'Premiere'
    priceEgp: integer("price_egp").notNull(),
    seatCapacity: integer("seat_capacity").notNull().default(16),
  },
  (table) => [
    uniqueIndex("uq_branch_experience").on(table.branchId, table.experienceType),
  ]
);

export const movies = pgTable(
  "movies",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull().unique(),
    duration: text("duration").notNull(),
    genres: text("genres").notNull(), // comma-separated
    language: text("language").notNull(),
    rating: text("rating").notNull(),
    year: text("year").notNull(),
    synopsis: text("synopsis").notNull(),
    imageUrl: text("image_url"),
    artworkTheme: text("artwork_theme").notNull(),
    status: text("status").notNull().default("now_showing"), // 'now_showing' | 'coming_soon'
    releaseWindow: text("release_window"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("idx_movies_status").on(table.status)]
);

export const showtimes = pgTable(
  "showtimes",
  {
    id: serial("id").primaryKey(),
    movieId: integer("movie_id")
      .references(() => movies.id, { onDelete: "cascade" })
      .notNull(),
    hallId: integer("hall_id")
      .references(() => halls.id, { onDelete: "cascade" })
      .notNull(),
    showTime: text("show_time").notNull(),
    showDate: text("show_date").notNull(),
  },
  (table) => [
    uniqueIndex("uq_showtime_slot").on(
      table.movieId,
      table.hallId,
      table.showTime,
      table.showDate
    ),
    index("idx_showtimes_movie_hall").on(table.movieId, table.hallId),
  ]
);

export const seats = pgTable(
  "seats",
  {
    id: serial("id").primaryKey(),
    hallId: integer("hall_id")
      .references(() => halls.id, { onDelete: "cascade" })
      .notNull(),
    seatNumber: text("seat_number").notNull(),
    rowLabel: text("row_label").notNull(),
    colNumber: integer("col_number").notNull(),
  },
  (table) => [uniqueIndex("uq_hall_seat").on(table.hallId, table.seatNumber)]
);

export const bookings = pgTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    bookingCode: text("booking_code").notNull().unique(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    showtimeId: integer("showtime_id")
      .references(() => showtimes.id, { onDelete: "cascade" })
      .notNull(),
    totalPriceEgp: integer("total_price_egp").notNull(),
    paymentMethod: text("payment_method").notNull().default("Card"),
    paymentStatus: text("payment_status").notNull().default("paid"), // 'paid' | 'refunded'
    status: text("status").notNull().default("confirmed"), // 'confirmed' | 'cancelled'
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_bookings_user").on(table.userId),
    index("idx_bookings_status").on(table.status),
    index("idx_bookings_created").on(table.createdAt),
  ]
);

export const bookingSeats = pgTable(
  "booking_seats",
  {
    id: serial("id").primaryKey(),
    bookingId: integer("booking_id")
      .references(() => bookings.id, { onDelete: "cascade" })
      .notNull(),
    showtimeId: integer("showtime_id")
      .references(() => showtimes.id, { onDelete: "cascade" })
      .notNull(),
    seatId: integer("seat_id")
      .references(() => seats.id, { onDelete: "cascade" })
      .notNull(),
    priceEgp: integer("price_egp").notNull(),
  },
  (table) => [
    uniqueIndex("uq_showtime_seat_lock").on(table.showtimeId, table.seatId),
    index("idx_booking_seats_booking").on(table.bookingId),
  ]
);

export const snacks = pgTable("snacks", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull().unique(),
  category: text("category").notNull(),
  priceEgp: integer("price_egp").notNull(),
});

export const bookingSnacks = pgTable(
  "booking_snacks",
  {
    id: serial("id").primaryKey(),
    bookingId: integer("booking_id")
      .references(() => bookings.id, { onDelete: "cascade" })
      .notNull(),
    snackId: integer("snack_id")
      .references(() => snacks.id, { onDelete: "cascade" })
      .notNull(),
    quantity: integer("quantity").notNull().default(1),
    unitPriceEgp: integer("unit_price_egp").notNull(),
  },
  (table) => [index("idx_booking_snacks_booking").on(table.bookingId)]
);

export const reminders = pgTable(
  "reminders",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    movieId: integer("movie_id")
      .references(() => movies.id, { onDelete: "cascade" })
      .notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("uq_user_movie_reminder").on(table.userId, table.movieId)]
);

export const reportJobs = pgTable(
  "report_jobs",
  {
    id: serial("id").primaryKey(),
    requestedByUserId: integer("requested_by_user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    jobType: text("job_type").notNull(), // 'revenue_summary' | 'hall_occupancy'
    status: text("status").notNull().default("queued"), // 'queued' | 'processing' | 'completed' | 'failed'
    filtersJson: text("filters_json").notNull().default("{}"),
    resultSummaryJson: text("result_summary_json"),
    csvContent: text("csv_content"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    completedAt: timestamp("completed_at"),
  },
  (table) => [index("idx_report_jobs_status").on(table.status)]
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    actorUserId: integer("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    details: text("details").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("idx_audit_created").on(table.createdAt)]
);

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  bookings: many(bookings),
  reminders: many(reminders),
  reportJobs: many(reportJobs),
}));

export const branchesRelations = relations(branches, ({ many }) => ({
  halls: many(halls),
}));

export const hallsRelations = relations(halls, ({ one, many }) => ({
  branch: one(branches, {
    fields: [halls.branchId],
    references: [branches.id],
  }),
  seats: many(seats),
  showtimes: many(showtimes),
}));

export const moviesRelations = relations(movies, ({ many }) => ({
  showtimes: many(showtimes),
  reminders: many(reminders),
}));

export const showtimesRelations = relations(showtimes, ({ one, many }) => ({
  movie: one(movies, {
    fields: [showtimes.movieId],
    references: [movies.id],
  }),
  hall: one(halls, {
    fields: [showtimes.hallId],
    references: [halls.id],
  }),
  bookings: many(bookings),
}));

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  user: one(users, {
    fields: [bookings.userId],
    references: [users.id],
  }),
  showtime: one(showtimes, {
    fields: [bookings.showtimeId],
    references: [showtimes.id],
  }),
  bookingSeats: many(bookingSeats),
  bookingSnacks: many(bookingSnacks),
}));

export const bookingSeatsRelations = relations(bookingSeats, ({ one }) => ({
  booking: one(bookings, {
    fields: [bookingSeats.bookingId],
    references: [bookings.id],
  }),
  seat: one(seats, {
    fields: [bookingSeats.seatId],
    references: [seats.id],
  }),
}));

export const bookingSnacksRelations = relations(bookingSnacks, ({ one }) => ({
  booking: one(bookings, {
    fields: [bookingSnacks.bookingId],
    references: [bookings.id],
  }),
  snack: one(snacks, {
    fields: [bookingSnacks.snackId],
    references: [snacks.id],
  }),
}));
