import { createServerDependencies } from "./bootstrap/create-server-dependencies";
import { env } from "./config/env";
import { createApp } from "./http/create-app";
import { runMigrations } from "./infrastructure/db/migrate";
import { loggerService } from "./services/logger-service";
import { principalHasScopes } from "./core";
import {
  SCORING_REALTIME_PATH,
  SCORING_REALTIME_PROTOCOL,
  type ScoringSocketData,
} from "./realtime/scoring-realtime-hub";

if (env.MIGRATE_ON_STARTUP) {
  await runMigrations(env.DATABASE_URL);
  loggerService.info({ message: "Migrations applied on startup" });
}

const dependencies = createServerDependencies();
const app = createApp(dependencies);
const scoringRealtime = dependencies.scoringRealtime;
const presenceTimer = setInterval(
  () => scoringRealtime.expireStalePresence(),
  5_000,
);
presenceTimer.unref();

loggerService.info({ message: "Server ready", port: env.PORT });

export default {
  async fetch(request: Request, server: Bun.Server<ScoringSocketData>) {
    const url = new URL(request.url);
    // Hono's Bun adapter reads connection metadata from the second fetch
    // argument. Preserve it when this wrapper delegates ordinary HTTP traffic.
    if (url.pathname !== SCORING_REALTIME_PATH) {
      return app.fetch(request, server);
    }

    const protocols = (request.headers.get("sec-websocket-protocol") ?? "")
      .split(",")
      .map((value) => value.trim());
    const token =
      protocols[0] === SCORING_REALTIME_PROTOCOL ? protocols[1] : null;
    if (!token) return new Response("Unauthorized", { status: 401 });

    try {
      const principal = await dependencies.tokenVerifier.verify(token);
      // Jurors (`scoring:jury`) and scoring admins and coordinators
      // (`scoring:admin|coordinator`, who watch every participant) may connect.
      const juror = principalHasScopes(principal, ["scoring:jury"]);
      const organizer =
        principalHasScopes(principal, ["scoring:admin"]) ||
        principalHasScopes(principal, ["scoring:coordinator"]);
      if (!juror && !organizer) {
        return new Response("Forbidden", { status: 403 });
      }
      const assignments = juror
        ? await scoringRealtime.assignmentsFor(principal.subject)
        : [];
      const upgraded = server.upgrade(request, {
        data: { subject: principal.subject, assignments, organizer },
        headers: { "Sec-WebSocket-Protocol": SCORING_REALTIME_PROTOCOL },
      });
      return upgraded
        ? undefined
        : new Response("WebSocket upgrade failed", { status: 400 });
    } catch {
      return new Response("Unauthorized", { status: 401 });
    }
  },
  websocket: {
    data: {} as ScoringSocketData,
    open(socket: Bun.ServerWebSocket<ScoringSocketData>) {
      scoringRealtime.open(socket);
    },
    message(
      socket: Bun.ServerWebSocket<ScoringSocketData>,
      message: string | Buffer,
    ) {
      void scoringRealtime
        .message(
          socket,
          typeof message === "string" ? message : message.toString(),
        )
        .catch((error) =>
          loggerService.error({
            message: "Scoring WebSocket message failed",
            error: error instanceof Error ? error.message : String(error),
          }),
        );
    },
    close(socket: Bun.ServerWebSocket<ScoringSocketData>) {
      scoringRealtime.close(socket);
    },
  },
  port: env.PORT,
};
