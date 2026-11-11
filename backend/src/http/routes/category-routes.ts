import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { setCategoryLabelsFn } from "../../app/category/categoryLabelFns";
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
  categoryLabelViewSchema,
  categoryWithCriteriaSchema,
  createSubcategoryBodySchema,
  setCategoryLabelsBodySchema,
  subcategorySchema,
  updateCategoryBodySchema,
  updateSubcategoryBodySchema,
} from "../../core";
import { requireScopes } from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  noContent,
  pathParam,
  Tags,
  validateJson,
} from "../openapi/helpers";
import type { AppEnv } from "../types";

/** Every write here needs `events:admin`. */
const adminScope = "Requires `events:admin`.";

/**
 * Category edit/delete + subcategories (grade brackets).
 * - Authenticated: list a category's subcategories.
 * - Admin (`events:admin`): edit/delete categories, manage subcategories.
 */
export function categoryRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>()
    .patch(
      "/categories/:id",
      describeRoute({
        tags: [Tags.categories],
        summary: "Update a category",
        description: adminScope,
        security: bearer,
        parameters: [pathParam("id", "Category id.")],
        responses: {
          200: envelope("Updated category", "category", categoryWithCriteriaSchema),
          400: errors[400](),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Category"),
          409: errors[409]("Criterion has scores, or a criterion name is taken in the category"),
        },
      }),
      requireScopes("events:admin"),
      validateJson(updateCategoryBodySchema, "Невалидни данни за категория"),
      async (c) => {
        const category = await updateCategoryFn(
          { id: c.req.param("id"), input: c.req.valid("json") },
          {
            categoryRepository: dependencies.categoryRepository,
            criterionRepository: dependencies.criterionRepository,
            categoryLabelRepository: dependencies.categoryLabelRepository,
            phaseRepository: dependencies.phaseRepository,
            scoreRepository: dependencies.scoreRepository,
          },
        );
        if (!category) {
          return c.json({ message: "Категорията не е намерена" }, 404);
        }
        return c.json({ category });
      },
    )

    .put(
      "/categories/:id/labels",
      describeRoute({
        tags: [Tags.categories],
        summary: "Save a category's labels",
        description:
          "Replaces the category's whole list of labels („Етикети“): rename, add, " +
          "reorder and remove in one transaction, matching existing labels by id; " +
          "the list order is the shown order. A label some participation has chosen " +
          "cannot be removed (409). Works for event categories and templates. " +
          adminScope,
        security: bearer,
        parameters: [pathParam("id", "Category id.")],
        responses: {
          200: envelope("Saved labels", "labels", z.array(categoryLabelViewSchema)),
          400: errors[400](),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Category"),
          409: errors[409]("Етикетът е избран от участници"),
        },
      }),
      requireScopes("events:admin"),
      validateJson(setCategoryLabelsBodySchema, "Невалидни етикети"),
      async (c) => {
        const labels = await dependencies.unitOfWork.run(
          (scope) =>
            setCategoryLabelsFn(
              { categoryId: c.req.param("id"), input: c.req.valid("json") },
              scope,
            ),
          { isolationLevel: "serializable" },
        );
        if (!labels) {
          return c.json({ message: "Категорията не е намерена" }, 404);
        }
        return c.json({ labels });
      },
    )

    .delete(
      "/categories/:id",
      describeRoute({
        tags: [Tags.categories],
        summary: "Delete a category",
        description: adminScope,
        security: bearer,
        parameters: [pathParam("id", "Category id.")],
        responses: {
          204: noContent,
          401: errors[401](),
          403: errors[403](),
          409: errors[409]("Категорията има регистрирани участници"),
        },
      }),
      requireScopes("events:admin"),
      async (c) => {
        await deleteCategoryFn(
          { id: c.req.param("id") },
          {
            categoryRepository: dependencies.categoryRepository,
            participationRepository: dependencies.participationRepository,
          },
        );
        return c.body(null, 204);
      },
    )

    .get(
      "/categories/:categoryId/subcategories",
      describeRoute({
        tags: [Tags.categories],
        summary: "List a category's subcategories",
        description: "Grade brackets for a category.",
        security: bearer,
        parameters: [pathParam("categoryId", "Category id.")],
        responses: {
          200: envelope(
            "Subcategories",
            "subcategories",
            z.array(subcategorySchema),
          ),
          401: errors[401](),
        },
      }),
      async (c) => {
        const subcategories = await listSubcategoriesByCategoryFn(
          { categoryId: c.req.param("categoryId") },
          { subcategoryRepository: dependencies.subcategoryRepository },
        );
        return c.json({ subcategories });
      },
    )

    .post(
      "/categories/:categoryId/subcategories",
      describeRoute({
        tags: [Tags.categories],
        summary: "Create a subcategory",
        description: adminScope,
        security: bearer,
        parameters: [pathParam("categoryId", "Category id.")],
        responses: {
          201: envelope(
            "Created subcategory",
            "subcategory",
            subcategorySchema,
          ),
          400: errors[400](),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("events:admin"),
      validateJson(createSubcategoryBodySchema, "Невалидни данни за възрастова група"),
      async (c) => {
        const subcategory = await createSubcategoryFn(
          { categoryId: c.req.param("categoryId"), ...c.req.valid("json") },
          { subcategoryRepository: dependencies.subcategoryRepository },
        );
        return c.json({ subcategory }, 201);
      },
    )

    .patch(
      "/subcategories/:id",
      describeRoute({
        tags: [Tags.categories],
        summary: "Update a subcategory",
        description: adminScope,
        security: bearer,
        parameters: [pathParam("id", "Subcategory id.")],
        responses: {
          200: envelope(
            "Updated subcategory",
            "subcategory",
            subcategorySchema,
          ),
          400: errors[400](),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Subcategory"),
          409: errors[409]("Възрастовата група има регистрирани участници"),
        },
      }),
      requireScopes("events:admin"),
      validateJson(updateSubcategoryBodySchema, "Невалидни данни за възрастова група"),
      async (c) => {
        const subcategory = await updateSubcategoryFn(
          { id: c.req.param("id"), input: c.req.valid("json") },
          {
            subcategoryRepository: dependencies.subcategoryRepository,
            registrationRepository: dependencies.registrationRepository,
            participationRepository: dependencies.participationRepository,
          },
        );
        if (!subcategory) {
          return c.json({ message: "Възрастовата група не е намерена" }, 404);
        }
        return c.json({ subcategory });
      },
    )

    .delete(
      "/subcategories/:id",
      describeRoute({
        tags: [Tags.categories],
        summary: "Delete a subcategory",
        description: adminScope,
        security: bearer,
        parameters: [pathParam("id", "Subcategory id.")],
        responses: {
          204: noContent,
          401: errors[401](),
          403: errors[403](),
          409: errors[409]("Възрастовата група има регистрирани участници"),
        },
      }),
      requireScopes("events:admin"),
      async (c) => {
        await deleteSubcategoryFn(
          { id: c.req.param("id") },
          {
            subcategoryRepository: dependencies.subcategoryRepository,
            participationRepository: dependencies.participationRepository,
          },
        );
        return c.body(null, 204);
      },
    );
}
