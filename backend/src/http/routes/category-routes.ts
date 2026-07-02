import type { Hono } from "hono";
import { deleteCategoryFn } from "../../app/category/deleteCategoryFn";
import { updateCategoryFn } from "../../app/category/updateCategoryFn";
import {
  createSubcategoryFn,
  deleteSubcategoryFn,
  listSubcategoriesByCategoryFn,
  updateSubcategoryFn,
} from "../../app/subcategory/subcategoryFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  createSubcategoryBodySchema,
  updateCategoryBodySchema,
  updateSubcategoryBodySchema,
} from "../../core";
import {
  createAuthMiddleware,
  requireScopes,
} from "../middleware/auth-middleware";
import type { AppEnv } from "../types";

/**
 * Category edit/delete + subcategories (grade brackets).
 * - Public: list a category's subcategories (register flow).
 * - Admin (`manage:events`): edit/delete categories, manage subcategories.
 */
export function registerCategoryRoutes(
  app: Hono<AppEnv>,
  dependencies: ServerDependencies,
): void {
  const authenticate = createAuthMiddleware({
    tokenVerifier: dependencies.tokenVerifier,
    loggerService: dependencies.loggerService,
  });

  app.patch(
    "/categories/:id",
    authenticate,
    requireScopes("manage:events"),
    async (c) => {
      const parsed = updateCategoryBodySchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json({ message: "Invalid category", issues: parsed.error.issues }, 400);
      }
      const category = await updateCategoryFn(
        { id: c.req.param("id"), input: parsed.data },
        { categoryRepository: dependencies.categoryRepository },
      );
      if (!category) {
        return c.json({ message: "Category not found" }, 404);
      }
      return c.json({ category });
    },
  );

  app.delete(
    "/categories/:id",
    authenticate,
    requireScopes("manage:events"),
    async (c) => {
      await deleteCategoryFn(
        { id: c.req.param("id") },
        { categoryRepository: dependencies.categoryRepository },
      );
      return c.body(null, 204);
    },
  );

  app.get("/categories/:categoryId/subcategories", async (c) => {
    const subcategories = await listSubcategoriesByCategoryFn(
      { categoryId: c.req.param("categoryId") },
      { subcategoryRepository: dependencies.subcategoryRepository },
    );
    return c.json({ subcategories });
  });

  app.post(
    "/categories/:categoryId/subcategories",
    authenticate,
    requireScopes("manage:events"),
    async (c) => {
      const parsed = createSubcategoryBodySchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json({ message: "Invalid subcategory", issues: parsed.error.issues }, 400);
      }
      const subcategory = await createSubcategoryFn(
        { categoryId: c.req.param("categoryId"), ...parsed.data },
        { subcategoryRepository: dependencies.subcategoryRepository },
      );
      return c.json({ subcategory }, 201);
    },
  );

  app.patch(
    "/subcategories/:id",
    authenticate,
    requireScopes("manage:events"),
    async (c) => {
      const parsed = updateSubcategoryBodySchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json({ message: "Invalid subcategory", issues: parsed.error.issues }, 400);
      }
      const subcategory = await updateSubcategoryFn(
        { id: c.req.param("id"), input: parsed.data },
        { subcategoryRepository: dependencies.subcategoryRepository },
      );
      if (!subcategory) {
        return c.json({ message: "Subcategory not found" }, 404);
      }
      return c.json({ subcategory });
    },
  );

  app.delete(
    "/subcategories/:id",
    authenticate,
    requireScopes("manage:events"),
    async (c) => {
      await deleteSubcategoryFn(
        { id: c.req.param("id") },
        { subcategoryRepository: dependencies.subcategoryRepository },
      );
      return c.body(null, 204);
    },
  );
}
