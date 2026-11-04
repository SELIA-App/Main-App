import { Hono } from "hono";
import { cors } from "hono/cors";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { getConfirmedCountFn } from "../../app/registration/getConfirmedCountFn";
import { getEventStatisticsFn } from "../../app/registration/getEventStatisticsFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { envelope, errors, pathParam, Tags } from "../openapi/helpers";
import { eventStatisticsSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

/** How long the backend reuses a confirmed count before querying again. */
export const CONFIRMED_COUNT_SERVER_TTL_MS = 30_000;
/** How long browsers / CDNs may cache the confirmed-count response. */
const CONFIRMED_COUNT_BROWSER_MAX_AGE_SECONDS = 60;

export function eventStatisticsRoutes(dependencies: ServerDependencies) {
  // Polled from every page of the contest website, so the count is kept in
  // memory per event (per process) instead of hitting the database each time.
  const confirmedCountCache = new Map<
    string,
    { value: number; expiresAt: number }
  >();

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
          "Statistics and participant rows for the event's registrations. " +
          "The counts include only confirmed registrations; the participant " +
          "rows also list waitlisted and cancelled registrations (marked with " +
          "isConfirmed: false). A participant who registered more than once " +
          "appears once, by their most recent registration. Bus drivers " +
          "are counted and displayed as " +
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
    )
    .use(
      "/events/:idOrSlug/confirmed-count",
      cors({
        origin: "*",
        allowMethods: ["GET", "OPTIONS"],
        allowHeaders: ["Content-Type"],
      }),
    )
    .get(
      "/events/:idOrSlug/confirmed-count",
      describeRoute({
        tags: [Tags.events, Tags.registrations],
        summary: "Get the event's confirmed registration count",
        description:
          "Number of registrations with status `confirmed` (every role) for " +
          "the event — a cheap counter for the contest website. Cached for " +
          `${CONFIRMED_COUNT_SERVER_TTL_MS / 1000}s on the server and ` +
          `${CONFIRMED_COUNT_BROWSER_MAX_AGE_SECONDS}s in the browser. No Logto token or scope is required.`,
        parameters: [pathParam("idOrSlug", "Event UUID or slug.")],
        responses: {
          200: envelope(
            "Confirmed registration count",
            "confirmedCount",
            z.number().int().nonnegative(),
          ),
          404: errors[404]("Event"),
        },
      }),
      async (c) => {
        const idOrSlug = c.req.param("idOrSlug");
        const now = Date.now();
        let cached = confirmedCountCache.get(idOrSlug);
        if (!cached || cached.expiresAt <= now) {
          const value = await getConfirmedCountFn(
            { idOrSlug },
            {
              eventRepository: dependencies.eventRepository,
              registrationRepository: dependencies.registrationRepository,
            },
          );
          cached = { value, expiresAt: now + CONFIRMED_COUNT_SERVER_TTL_MS };
          confirmedCountCache.set(idOrSlug, cached);
        }
        c.header(
          "Cache-Control",
          `public, max-age=${CONFIRMED_COUNT_BROWSER_MAX_AGE_SECONDS}`,
        );
        return c.json({ confirmedCount: cached.value });
      },
    );
}
