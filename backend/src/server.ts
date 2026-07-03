import { createServerDependencies } from "./bootstrap/create-server-dependencies";
import { env } from "./config/env";
import { createApp } from "./http/create-app";
import { runMigrations } from "./infrastructure/db/migrate";
import { loggerService } from "./services/logger-service";

if (env.MIGRATE_ON_STARTUP) {
  await runMigrations(env.DATABASE_URL);
  loggerService.info({ message: "Migrations applied on startup" });
}

const dependencies = createServerDependencies();
const app = createApp(dependencies);

loggerService.info({ message: "Server ready", port: env.PORT });

export default {
  fetch: app.fetch,
  port: env.PORT,
};
