import { Hono } from "hono";
import { cors } from "hono/cors";
import { describeRoute } from "hono-openapi";
import { getEventStatisticsFn } from "../../app/registration/getEventStatisticsFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { envelope, errors, pathParam, Tags } from "../openapi/helpers";
import { eventStatisticsSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

export function eventStatisticsRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>()
    .use(
      "/events/:idOrSlug/statistics",
      cors({
        origin: "*",
        allowMethods: ["GET", "OPTIONS"],
        allowHeaders: ["Content-Type"],
      }),
    )
    .get(
      "/events/:idOrSlug/statistics",
      describeRoute({
        tags: [Tags.events, Tags.registrations],
        summary: "Get event statistics",
        description:
          "Statistics and participant rows for the event's registrations, " +
          "including waitlisted and cancelled registrations (marked with " +
          "isConfirmed: false). Bus drivers are counted and displayed as " +
          "chaperones. No Logto token or scope is required.",
        parameters: [pathParam("idOrSlug", "Event UUID or slug.")],
        responses: {
          200: envelope(
            "Event statistics",
            "statistics",
            eventStatisticsSchema,
          ),
          404: errors[404]("Event"),
          500: errors[500](),
        },
      }),
      async (c) => {
        const idOrSlug = c.req.param("idOrSlug");
        const statistics = await getEventStatisticsFn(
          { idOrSlug },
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
