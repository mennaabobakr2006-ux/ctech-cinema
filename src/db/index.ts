
import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.ts";

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connectionString = process.env["DATABASE_URL"];

    if (!connectionString) {
      throw new Error(
        "DATABASE_URL must be set in environment variables."
      );
    }

    global._postgresPool = new Pool({
      connectionString,
      max: 3,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on("error", (err) => {
      console.error(
        "Unexpected error on idle SQL pool client:",
        err
      );
    });
  }

  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });
export { pool };
