import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

export const MIGRATIONS_FOLDER = "./drizzle";

/**
 * Apply pending SQL migrations. Depends only on DATABASE_URL (not the full app
 * config) so it can run as a standalone ops step. Uses a dedicated
 * single-connection client, as recommended for migrations, and always closes it.
 */
export async function runMigrations(
  databaseUrl = process.env.DATABASE_URL,
): Promise<void> {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to run migrations");
  }

  const migrationClient = postgres(databaseUrl, {
    max: 1,
    onnotice: () => {},
  });
  try {
    await migrate(drizzle(migrationClient), {
      migrationsFolder: MIGRATIONS_FOLDER,
    });
  } finally {
    await migrationClient.end();
  }
}

// Allow running directly: `bun run src/infrastructure/db/migrate.ts`
if (import.meta.main) {
  runMigrations()
    .then(() => {
      console.info("Migrations applied successfully");
      process.exit(0);
    })
    .catch((error) => {
      console.error("Migration failed:", error);
      process.exit(1);
    });
}
