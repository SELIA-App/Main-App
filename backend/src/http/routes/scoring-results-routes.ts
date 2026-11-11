import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import {
  getCategoryResultsFn,
  getSubcategoryResultsFn,
} from "../../app/scoring/getCategoryResultsFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { principalHasScopes, type Principal } from "../../core";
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
  "Requires `scoring:admin`, `scoring:coordinator`, `service:read-scores`, or " +
  "`scoring:jury` with a jury assignment in the category (403 otherwise).";

/**
 * The subject whose assignments gate the read: set only for a juror who holds
 * none of the permissions that read every category.
 */
const restrictedJuror = (principal: Principal): string | undefined =>
  principalHasScopes(principal, ["scoring:jury"]) &&
  !principalHasScopes(principal, ["scoring:admin"]) &&
  !principalHasScopes(principal, ["scoring:coordinator"]) &&
  !principalHasScopes(principal, ["service:read-scores"])
    ? principal.subject
    : undefined;

/**
 * Read-only scoring results: per-criterion averages, jury/external/total,
 * places that skip after a tie and tie-inclusive top-N — all from the single scoring engine. Guarded by `readScope`.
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
    juryAssignmentRepository: dependencies.juryAssignmentRepository,
    participantGroupRepository: dependencies.participantGroupRepository,
    participantLogisticsRepository: dependencies.participantLogisticsRepository,
  };

  return new Hono<AppEnv>()
    .get(
      "/events/:eventId/categories/:categoryId/results",
      describeRoute({
        tags: [Tags.scoringResults],
        summary: "Category results",
        description: `Computed ranking/averages/top-N for a category. In a group category members of one Participant group share their total and place, Top-N counts groups, and \`groups\` lists them. ${readScope}`,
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
            jurySubject: restrictedJuror(c.get("principal")),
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
          409: errors[409]("A group category is ranked only as a whole"),
        },
      }),
      view,
      async (c) => {
        const data = await getSubcategoryResultsFn(
          {
            eventId: c.req.param("eventId"),
            subcategoryId: c.req.param("subcategoryId"),
            jurySubject: restrictedJuror(c.get("principal")),
          },
          resultsDeps,
        );
        return c.json(data);
      },
    );
}
