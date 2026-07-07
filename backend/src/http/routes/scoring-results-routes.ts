import type { Hono } from "hono";
import {
  getCategoryResultsFn,
  getSubcategoryResultsFn,
  SubcategoryNotFoundError,
} from "../../app/scoring/getCategoryResultsFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  createAuthMiddleware,
  requireScopes,
} from "../middleware/auth-middleware";
import type { AppEnv } from "../types";

/**
 * Read-only scoring results: per-criterion averages, jury/external/total,
 * dense ranking, tie-inclusive top-N, and duplicate-total groups — all from the
 * single scoring engine. Guarded by `read:scores`.
 */
export function registerScoringResultsRoutes(
  app: Hono<AppEnv>,
  dependencies: ServerDependencies,
): void {
  const authenticate = createAuthMiddleware({
    tokenVerifier: dependencies.tokenVerifier,
    loggerService: dependencies.loggerService,
  });
  const view = [authenticate, requireScopes("read:scores")] as const;

  const resultsDeps = {
    registrationRepository: dependencies.registrationRepository,
    categoryRepository: dependencies.categoryRepository,
    criterionRepository: dependencies.criterionRepository,
    scoreRepository: dependencies.scoreRepository,
    eventScoringConfigRepository: dependencies.eventScoringConfigRepository,
    subcategoryRepository: dependencies.subcategoryRepository,
  };

  app.get(
    "/events/:eventId/categories/:categoryId/results",
    ...view,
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
  );

  app.get(
    "/events/:eventId/subcategories/:subcategoryId/results",
    ...view,
    async (c) => {
      try {
        const data = await getSubcategoryResultsFn(
          {
            eventId: c.req.param("eventId"),
            subcategoryId: c.req.param("subcategoryId"),
          },
          resultsDeps,
        );
        return c.json(data);
      } catch (error) {
        if (error instanceof SubcategoryNotFoundError) {
          return c.json({ message: error.message }, 404);
        }
        throw error;
      }
    },
  );
}
