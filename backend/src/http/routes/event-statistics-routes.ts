import { Hono } from "hono";
import { cors } from "hono/cors";
import { describeRoute } from "hono-openapi";
import { getEventStatisticsFn } from "../../app/registration/getEventStatisticsFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { envelope, errors, pathParam, Tags } from "../openapi/helpers";
import { eventStatisticsSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

const allowedOrigins = new Set([
  "https://contest.example.org",
  "http://localhost:5180",
]);

export function eventStatisticsRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>()
    .use(
      "/events/:eventId/statistics",
      cors({
        origin: (origin) => (allowedOrigins.has(origin) ? origin : undefined),
        allowMethods: ["GET", "OPTIONS"],
        allowHeaders: ["Content-Type"],
      }),
    )
    .get(
      "/events/:eventId/statistics",
      describeRoute({
        tags: [Tags.events, Tags.registrations],
        summary: "Get event statistics",
        description:
          "Confirmed-participant statistics and safe participant rows. " +
          "No Logto token or scope is required.",
        parameters: [pathParam("eventId", "Event id (UUID).")],
        responses: {
          200: envelope(
            "Event statistics",
            "statistics",
            eventStatisticsSchema,
          ),
          400: errors[400]("Invalid event id"),
          404: errors[404]("Event"),
          500: errors[500](),
        },
      }),
      async (c) => {
        const eventId = c.req.param("eventId");
        const statistics = await getEventStatisticsFn(
          { eventId },
          {
            eventRepository: dependencies.eventRepository,
            registrationRepository: dependencies.registrationRepository,
            categoryRepository: dependencies.categoryRepository,
            subcategoryRepository: dependencies.subcategoryRepository,
            participantDirectory: dependencies.participantDirectory,
          },
        );
        return c.json({ statistics });
      },
    );
}
