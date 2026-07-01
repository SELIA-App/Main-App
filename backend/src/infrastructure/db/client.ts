import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../../config/env";
import * as schema from "./schema";

/**
 * postgres.js connection pool. Connections are established lazily on first
 * query, so importing this module does not require a reachable database.
 */
const client = postgres(env.DATABASE_URL, {
  max: env.DATABASE_POOL_MAX,
  onnotice: () => {},
});

export const db = drizzle(client, { schema });

export type Database = typeof db;

export async function closeDatabase(): Promise<void> {
  await client.end();
}
