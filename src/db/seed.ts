
import crypto from "crypto";
import { count, eq, inArray } from "drizzle-orm";
import { db } from "./index.ts";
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
} from "./schema.ts";

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

const SEAT_ROWS = ["A", "B", "C", "D"];
const SEAT_COLS = [1, 2, 3, 4];
const DEFAULT_SHOWTIMES = ["10:00 AM", "01:30 PM", "04:45 PM", "08:00 PM"];

const MOVIE_CATALOG = [
  {
    slug: "dune-part-three",
    title: "Dune: Part Three",
    duration: "2h 45m",
    genres: "Sci-Fi,Action,Adventure",
    language: "English",
    rating: "PG-13",
    year: "2026",
    synopsis:
      "The epic conclusion to the Arrakis saga as Paul Atreides faces the consequences of empire in unprecedented IMAX scale.",
    imageUrl: "/assets/aistudio/P_HO00013132_1795009844803_d4ae091c.jpg",
    artworkTheme: "dune",
    status: "now_showing",
  },
  {
    slug: "hunger-games-sunrise-on-the-reaping",
    title: "The Hunger Games: Sunrise on the Reaping",
    duration: "2h 20m",
    genres: "Action,Drama,Sci-Fi",
    language: "English",
    rating: "PG-13",
    year: "2026",
    synopsis:
      "Set twenty-four years before Katniss Everdeen, young Haymitch Abernathy enters the ruthless 50th Hunger Games.",
    imageUrl: "/assets/aistudio/P_HO00013542_1790335408400_00393626.jpg",
    artworkTheme: "hunger",
    status: "now_showing",
  },
  {
    slug: "violent-night-2",
    title: "Violent Night 2",
    duration: "1h 55m",
    genres: "Action,Comedy,Thriller",
    language: "English",
    rating: "R",
    year: "2026",
    synopsis:
      "Santa Claus returns with heavier fists and festive fury when a new holiday heist threatens an unsuspecting family.",
    imageUrl: "/assets/aistudio/P_HO00013590_1787744179734_54ea1d0a.jpg",
    artworkTheme: "espionage",
    status: "now_showing",
  },
  {
    slug: "wala-kan-ala-el-bal",
    title: "Wala Kan Ala El-Bal",
    duration: "1h 50m",
    genres: "Romance,Comedy",
    language: "Arabic",
    rating: "PG",
    year: "2026",
    synopsis:
      "A sunlit Egyptian romantic comedy about unexpected love stories colliding above the Nile and hot-air balloon skies.",
    imageUrl: "/assets/aistudio/P_HO00013648_1792992542800_05517cd1.jpg",
    artworkTheme: "sevendogs",
    status: "now_showing",
  },
  {
    slug: "matloob-aeleyan",
    title: "Matloob A'eleyan",
    duration: "1h 48m",
    genres: "Comedy,Family",
    language: "Arabic",
    rating: "PG",
    year: "2026",
    synopsis:
      "A chaotic family comedy sparked by a toy-aisle mishap that turns an ordinary dad into an overnight viral sensation.",
    imageUrl: "/assets/aistudio/P_HO00013664_1791446223943_10e22768.jpg",
    artworkTheme: "sevendogs",
    status: "now_showing",
  },
  {
    slug: "hadoota",
    title: "Hadoota",
    duration: "2h 10m",
    genres: "Drama,Thriller",
    language: "Arabic",
    rating: "PG-13",
    year: "2026",
    synopsis:
      "A gripping ensemble story where one mysterious red notebook unravels the hidden secrets linking six strangers.",
    imageUrl: "/assets/aistudio/P_HO00013755_1793793510180_936a22b6.jpg",
    artworkTheme: "academy",
    status: "now_showing",
  },
  {
    slug: "leila-bazet-khales",
    title: "Leila Bazet Khales",
    duration: "1h 45m",
    genres: "Comedy,Romance",
    language: "Arabic",
    rating: "PG",
    year: "2026",
    synopsis:
      "Everything that can go wrong does go wrong on one wild Cairo night as a hopeful suitor tries to win back his night.",
    imageUrl: "/assets/aistudio/P_HO00013904_1795158862960_bd40db88.jpg",
    artworkTheme: "sevendogs",
    status: "now_showing",
  },
  {
    slug: "jumbo",
    title: "Jumbo",
    duration: "1h 42m",
    genres: "Family,Adventure,Comedy",
    language: "English",
    rating: "G",
    year: "2026",
    synopsis:
      "A heartwarming animated adventure about Don and his loyal friends setting out on a colorful neighborhood quest.",
    imageUrl: "/assets/aistudio/P_HO00013943_1796797554231_c4b39761.jpg",
    artworkTheme: "goodwill",
    status: "now_showing",
  },
  {
    slug: "interstellar-imax",
    title: "Interstellar (IMAX)",
    duration: "2h 49m",
    genres: "Sci-Fi,Adventure",
    language: "English",
    rating: "PG-13",
    year: "2014",
    synopsis:
      "Special 70mm IMAX anniversary revival following explorers through a wormhole to secure humanity's future.",
    imageUrl: "/assets/aistudio/images_0249e073.jpg",
    artworkTheme: "interstellar",
    status: "coming_soon",
    releaseWindow: "Next Month",
  },
  {
    slug: "the-odyssey-imax",
    title: "The Odyssey (IMAX)",
    duration: "2h 55m",
    genres: "Action,Adventure,Drama",
    language: "English",
    rating: "PG-13",
    year: "2027",
    synopsis:
      "An epic mythic voyage across treacherous seas and ancient kingdoms filmed exclusively for large-format IMAX.",
    imageUrl: "/assets/aistudio/images__1__cf77244b.jpg",
    artworkTheme: "mummy",
    status: "coming_soon",
    releaseWindow: "Coming 2027",
  },
] as const;

let seedPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = seedDatabase().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function seedMoviesAndBookings(
  allHalls: (typeof halls.$inferSelect)[],
  allBranches: (typeof branches.$inferSelect)[],
  standardUser: typeof users.$inferSelect | undefined,
  insertedSnacks: (typeof snacks.$inferSelect)[]
) {
  const today = new Date().toISOString().slice(0, 10);

  const insertedMovies = await db
    .insert(movies)
    .values([...MOVIE_CATALOG])
    .onConflictDoNothing()
    .returning();

  const allMovies =
    insertedMovies.length > 0 ? insertedMovies : await db.select().from(movies);
  const nowShowing = allMovies.filter((m) => m.status === "now_showing");

  const showtimeValues = nowShowing.flatMap((m) =>
    allHalls.flatMap((h) =>
      DEFAULT_SHOWTIMES.map((showTime) => ({
        movieId: m.id,
        hallId: h.id,
        showTime,
        showDate: today,
      }))
    )
  );

  const insertedShowtimes = await db
    .insert(showtimes)
    .values(showtimeValues)
    .onConflictDoNothing()
    .returning();

  const allShowtimes =
    insertedShowtimes.length > 0
      ? insertedShowtimes
      : await db.select().from(showtimes);

  if (standardUser && allShowtimes.length > 0) {
    const allSeats = await db.select().from(seats);
    const popcorn = insertedSnacks.find((s) => s.slug === "popcorn-l");
    const cola = insertedSnacks.find((s) => s.slug === "cola");

    const sampleTargets = [
      { movieTitle: "Dune: Part Three", branchName: "Cairo", exp: "Premiere", time: "08:00 PM", seatNums: ["B2", "B3"], code: "CT-8A2F19" },
      { movieTitle: "Violent Night 2", branchName: "Cairo", exp: "Standard", time: "04:45 PM", seatNums: ["C2"], code: "CT-41D9C0" },
      { movieTitle: "Wala Kan Ala El-Bal", branchName: "Alexandria", exp: "Standard", time: "08:00 PM", seatNums: ["A1", "A2"], code: "CT-77C2E1" },
      { movieTitle: "Jumbo", branchName: "Giza", exp: "Standard", time: "01:30 PM", seatNums: ["D3"], code: "CT-90B4A2" },
    ];

    for (const target of sampleTargets) {
      const m = nowShowing.find((x) => x.title === target.movieTitle);
      const b = allBranches.find((x) => x.name === target.branchName);
      const h = allHalls.find(
        (x) => x.branchId === b?.id && x.experienceType === target.exp
      );
      const st = allShowtimes.find(
        (s) =>
          s.movieId === m?.id &&
          s.hallId === h?.id &&
          s.showTime === target.time
      );

      if (!m || !h || !st) continue;

      const hallSeats = allSeats.filter(
        (s) => s.hallId === h.id && target.seatNums.includes(s.seatNumber)
      );
      if (hallSeats.length === 0) continue;

      const snacksCost =
        target.code === "CT-8A2F19" && popcorn && cola
          ? popcorn.priceEgp + cola.priceEgp
          : 0;
      const total = hallSeats.length * h.priceEgp + snacksCost;

      const [bk] = await db
        .insert(bookings)
        .values({
          bookingCode: target.code,
          userId: standardUser.id,
          showtimeId: st.id,
          totalPriceEgp: total,
          paymentMethod: "Visa •••• 4242",
          paymentStatus: "paid",
          status: "confirmed",
        })
        .onConflictDoNothing()
        .returning();

      if (!bk) continue;

      for (const seatObj of hallSeats) {
        await db
          .insert(bookingSeats)
          .values({
            bookingId: bk.id,
            showtimeId: st.id,
            seatId: seatObj.id,
            priceEgp: h.priceEgp,
          })
          .onConflictDoNothing();
      }

      if (target.code === "CT-8A2F19" && popcorn && cola) {
        await db.insert(bookingSnacks).values([
          {
            bookingId: bk.id,
            snackId: popcorn.id,
            quantity: 1,
            unitPriceEgp: popcorn.priceEgp,
          },
          {
            bookingId: bk.id,
            snackId: cola.id,
            quantity: 1,
            unitPriceEgp: cola.priceEgp,
          },
        ]);
      }
    }
  }
}

export async function seedDatabase(): Promise<void> {
  const seedAdminPassword = process.env.SEED_ADMIN_PASSWORD;
  const seedStaffPassword = process.env.SEED_STAFF_PASSWORD;
  const seedUserPassword = process.env.SEED_USER_PASSWORD;

  if (!seedAdminPassword || !seedStaffPassword || !seedUserPassword) {
    throw new Error("All SEED password environment variables are required.");
  }

  // Check if legacy movies exist and upgrade catalog cleanly
  const legacySlugs = [
    "mr-mrs-smith",
    "whiplash",
    "dead-poets-society",
    "hunger-games",
    "good-will-hunting",
    "7-dogs",
    "harry-potter",
    "the-mummy",
    "dune-part-three",
  ];

  const [hasLegacy] = await db
    .select({ id: movies.id })
    .from(movies)
    .where(eq(movies.slug, "mr-mrs-smith"));

  if (hasLegacy) {
    await db.delete(movies).where(inArray(movies.slug, legacySlugs));
    const [allHalls, allBranches, allSnacks, userRows] = await Promise.all([
      db.select().from(halls),
      db.select().from(branches),
      db.select().from(snacks),
      db.select().from(users).where(eq(users.email, "user@ctech.com")),
    ]);

    await seedMoviesAndBookings(allHalls, allBranches, userRows[0], allSnacks);

    await db.insert(auditLogs).values({
      actorUserId: userRows[0]?.id ?? null,
      action: "CATALOG_UPDATED",
      entityType: "movie",
      entityId: "all",
      details: "Replaced legacy catalog with 8 new 2026 theatrical releases and posters",
    });
    return;
  }

  const [{ value: movieCount }] = await db
    .select({ value: count() })
    .from(movies);

  if (Number(movieCount) > 0) {
    await Promise.all([
      db
        .update(movies)
        .set({ imageUrl: "/assets/aistudio/images_0249e073.jpg" })
        .where(eq(movies.slug, "interstellar-imax")),
      db
        .update(movies)
        .set({ imageUrl: "/assets/aistudio/images__1__cf77244b.jpg" })
        .where(eq(movies.slug, "the-odyssey-imax")),
    ]);
    return;
  }

  // Create default accounts for each role
  const insertedUsers = await db
    .insert(users)
    .values([
      {
        uid: "local-super-admin",
        fullName: "Nadia Mansour (Super Admin)",
        email: "admin@ctech.com",
        passwordHash: hashPasswordScrypt(seedAdminPassword),
        role: "super_admin",
      },
      {
        uid: "local-staff-ops",
        fullName: "Karim Adel (Staff)",
        email: "staff@ctech.com",
        passwordHash: hashPasswordScrypt(seedStaffPassword),
        role: "staff",
      },
      {
        uid: "local-standard-user",
        fullName: "Nour Hassan",
        email: "user@ctech.com",
        passwordHash: hashPasswordScrypt(seedUserPassword),
        role: "user",
      },
    ])
    .onConflictDoNothing()
    .returning();

  const standardUser =
    insertedUsers.find((u) => u.email === "user@ctech.com") ??
    (await db.select().from(users).where(eq(users.email, "user@ctech.com")))[0];

  const branchRows = await db
    .insert(branches)
    .values([
      { name: "Cairo", address: "City Stars Mall, Nasr City, Cairo" },
      { name: "Alexandria", address: "San Stefano Grand Plaza, Alexandria" },
      { name: "Giza", address: "Mall of Egypt, 6th of October, Giza" },
    ])
    .onConflictDoNothing()
    .returning();

  const allBranches =
    branchRows.length > 0 ? branchRows : await db.select().from(branches);

  const hallValues = allBranches.flatMap((b) => [
    {
      branchId: b.id,
      name: `${b.name} Hall 1 (Standard)`,
      experienceType: "Standard",
      priceEgp: 120,
      seatCapacity: 16,
    },
    {
      branchId: b.id,
      name: `${b.name} Hall 2 (Premiere VIP)`,
      experienceType: "Premiere",
      priceEgp: 220,
      seatCapacity: 16,
    },
  ]);

  const insertedHalls = await db
    .insert(halls)
    .values(hallValues)
    .onConflictDoNothing()
    .returning();

  const allHalls =
    insertedHalls.length > 0 ? insertedHalls : await db.select().from(halls);

  const seatValues = allHalls.flatMap((h) =>
    SEAT_ROWS.flatMap((rowLabel) =>
      SEAT_COLS.map((colNumber) => ({
        hallId: h.id,
        seatNumber: `${rowLabel}${colNumber}`,
        rowLabel,
        colNumber,
      }))
    )
  );

  await db.insert(seats).values(seatValues).onConflictDoNothing();

  const insertedSnacks = await db
    .insert(snacks)
    .values([
      {
        slug: "popcorn-l",
        name: "Large Caramel Popcorn",
        category: "Popcorn & Snacks",
        priceEgp: 85,
      },
      {
        slug: "nachos",
        name: "Cheese Nachos",
        category: "Popcorn & Snacks",
        priceEgp: 95,
      },
      {
        slug: "cola",
        name: "Large Cola",
        category: "Beverages",
        priceEgp: 45,
      },
      {
        slug: "ice-coffee",
        name: "Iced Caramel Latte",
        category: "Beverages",
        priceEgp: 70,
      },
      {
        slug: "hotdog",
        name: "Classic Hot Dog",
        category: "Hot Food",
        priceEgp: 110,
      },
      {
        slug: "pizza",
        name: "Mini Pepperoni Pizza",
        category: "Hot Food",
        priceEgp: 130,
      },
    ])
    .onConflictDoNothing()
    .returning();

  const allSnacks =
    insertedSnacks.length > 0 ? insertedSnacks : await db.select().from(snacks);

  await seedMoviesAndBookings(allHalls, allBranches, standardUser, allSnacks);

  await db.insert(auditLogs).values({
    actorUserId: standardUser?.id ?? null,
    action: "SEED_INITIALIZED",
    entityType: "system",
    entityId: "seed",
    details:
      "Initialized 8 new 2026 theatrical releases, branches, 3 RBAC roles, and sample bookings",
  });
}
