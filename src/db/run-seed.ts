import "dotenv/config";
import { seedDatabase } from "./seed.ts";
import { pool } from "./index.ts";

try {
  console.log("Starting database seed...");
  await seedDatabase();
  console.log("Database seeded successfully!");
} catch (error) {
  console.error("Seed failed:", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}