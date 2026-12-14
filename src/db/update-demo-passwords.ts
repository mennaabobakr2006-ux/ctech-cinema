
import "dotenv/config";
import { eq } from "drizzle-orm";
import { db, pool } from "./index.ts";
import { users } from "./schema.ts";
import { hashPasswordScrypt } from "./seed.ts";

async function main() {
  const accounts = [
    {
      email: "admin@ctech.com",
      envKey: "SEED_ADMIN_PASSWORD",
    },
    {
      email: "staff@ctech.com",
      envKey: "SEED_STAFF_PASSWORD",
    },
    {
      email: "user@ctech.com",
      envKey: "SEED_USER_PASSWORD",
    },
  ];

  for (const account of accounts) {
    const password = process.env[account.envKey];

    if (!password) {
      throw new Error(`${account.envKey} is missing from .env`);
    }

    const result = await db
      .update(users)
      .set({ passwordHash: hashPasswordScrypt(password) })
      .where(eq(users.email, account.email))
      .returning({ email: users.email });

    if (result.length === 0) {
      throw new Error(`Account not found: ${account.email}`);
    }

    console.log(`Updated password for: ${account.email}`);
  }

  console.log("All demo passwords updated successfully.");
}

main()
  .catch((error) => {
    console.error("Password update failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
