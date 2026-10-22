import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import {
  getCategoryResultsFn,
  getSubcategoryResultsFn,
} from "../../app/scoring/getCategoryResultsFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { requireAnyScope } from "../middleware/auth-middleware";
import {
  bearer,
  errors,
  jsonResponse,
  pathParam,
  Tags,
} from "../openapi/helpers";
import { scopeResultsSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

/** Read scope for the results endpoints. */
const readScope =
  "Requires `scoring:admin`, `scoring:coordinator`, `scoring:jury` or `service:read-scores`.";

/**
 * Read-only scoring results: per-criterion averages, jury/external/total,
 * dense ranking and tie-inclusive top-N — all from the single scoring engine. Guarded by `readScope`.
 */
export function scoringResultsRoutes(dependencies: ServerDependencies) {
  const view = requireAnyScope(
    "scoring:admin",
    "scoring:coordinator",
    "scoring:jury",
    "service:read-scores",
  );

  const resultsDeps = {
    registrationRepository: dependencies.registrationRepository,
    categoryRepository: dependencies.categoryRepository,
    criterionRepository: dependencies.criterionRepository,
    scoreRepository: dependencies.scoreRepository,
    eventScoringConfigRepository: dependencies.eventScoringConfigRepository,
    subcategoryRepository: dependencies.subcategoryRepository,
    eventRepository: dependencies.eventRepository,
    phaseRepository: dependencies.phaseRepository,
  };

  return new Hono<AppEnv>()
    .get(
      "/events/:eventId/categories/:categoryId/results",
      describeRoute({
        tags: [Tags.scoringResults],
        summary: "Category results",
        description: `Computed ranking/averages/top-N for a category. ${readScope}`,
        security: bearer,
        parameters: [
          pathParam("eventId", "Event id."),
          pathParam("categoryId", "Category id."),
        ],
        responses: {
          200: jsonResponse("Category results", scopeResultsSchema),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      view,
      async (c) => {
        const data = await getCategoryResultsFn(
          {
            eventId: c.req.param("eventId"),
            categoryId: c.req.param("categoryId"),
          },
          resultsDeps,
        );
        return c.json(data);
      },
    )

    .get(
      "/events/:eventId/subcategories/:subcategoryId/results",
      describeRoute({
        tags: [Tags.scoringResults],
        summary: "Subcategory results",
        description: `Computed ranking/averages/top-N for a subcategory. ${readScope}`,
        security: bearer,
        parameters: [
          pathParam("eventId", "Event id."),
          pathParam("subcategoryId", "Subcategory id."),
        ],
        responses: {
          200: jsonResponse("Subcategory results", scopeResultsSchema),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Subcategory"),
        },
      }),
      view,
      async (c) => {
        const data = await getSubcategoryResultsFn(
          {
            eventId: c.req.param("eventId"),
            subcategoryId: c.req.param("subcategoryId"),
          },
          resultsDeps,
        );
        return c.json(data);
      },
    );
}
