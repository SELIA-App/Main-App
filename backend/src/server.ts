import { createServerDependencies } from "./bootstrap/create-server-dependencies";
import { env } from "./config/env";
import { createApp } from "./http/create-app";
import { runMigrations } from "./infrastructure/db/migrate";

if (env.MIGRATE_ON_STARTUP) {
  await runMigrations(env.DATABASE_URL);
  console.info("Migrations applied on startup");
}

const dependencies = createServerDependencies();
const app = createApp(dependencies);

export default {
  fetch: app.fetch,
  port: env.PORT,
};
