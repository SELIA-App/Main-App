import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { createCategoryFn } from "../../app/category/createCategoryFn";
import { listCategoriesByEventTypeFn } from "../../app/category/listCategoriesByEventTypeFn";
import {
  createEventTypeFn,
  deleteEventTypeFn,
  listEventTypesFn,
  updateEventTypeFn,
} from "../../app/event-type/eventTypeFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  categorySchema,
  createCategoryBodySchema,
  createEventTypeInputSchema,
  eventTypeSchema,
  updateEventTypeInputSchema,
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

/** All operations here need the `manage:events` admin scope. */
const adminScope = "Requires scope `manage:events`.";

/**
 * Event types + their categories.
 * Administrative template data: all operations require `manage:events`.
 */
export function eventTypeRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>()
    .get(
      "/event-types",
      describeRoute({
        tags: [Tags.eventTypes],
        summary: "List event types",
        description: adminScope,
        security: bearer,
        responses: {
          200: envelope("Event types", "eventTypes", z.array(eventTypeSchema)),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("manage:events"),
      async (c) => {
        const eventTypes = await listEventTypesFn({
          eventTypeRepository: dependencies.eventTypeRepository,
        });
        return c.json({ eventTypes });
      },
    )

    .post(
      "/event-types",
      describeRoute({
        tags: [Tags.eventTypes],
        summary: "Create an event type",
        description: adminScope,
        security: bearer,
        responses: {
          201: envelope("Created event type", "eventType", eventTypeSchema),
          400: errors[400](),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("manage:events"),
      validateJson(createEventTypeInputSchema, "Невалидни данни за вид състезание"),
      async (c) => {
        const eventType = await createEventTypeFn(c.req.valid("json"), {
          eventTypeRepository: dependencies.eventTypeRepository,
        });
        return c.json({ eventType }, 201);
      },
    )

    .patch(
      "/event-types/:id",
      describeRoute({
        tags: [Tags.eventTypes],
        summary: "Update an event type",
        description: adminScope,
        security: bearer,
        parameters: [pathParam("id", "Event type id.")],
        responses: {
          200: envelope("Updated event type", "eventType", eventTypeSchema),
          400: errors[400](),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Event type"),
        },
      }),
      requireScopes("manage:events"),
      validateJson(updateEventTypeInputSchema, "Невалидни данни за вид състезание"),
      async (c) => {
        const eventType = await updateEventTypeFn(
          { id: c.req.param("id"), input: c.req.valid("json") },
          { eventTypeRepository: dependencies.eventTypeRepository },
        );
        if (!eventType) {
          return c.json({ message: "Видът състезание не е намерен" }, 404);
        }
        return c.json({ eventType });
      },
    )

    .delete(
      "/event-types/:id",
      describeRoute({
        tags: [Tags.eventTypes],
        summary: "Delete an event type",
        description: adminScope,
        security: bearer,
        parameters: [pathParam("id", "Event type id.")],
        responses: {
          204: noContent,
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("manage:events"),
      async (c) => {
        await deleteEventTypeFn(
          { id: c.req.param("id") },
          { eventTypeRepository: dependencies.eventTypeRepository },
        );
        return c.body(null, 204);
      },
    )

    .get(
      "/event-types/:typeId/categories",
      describeRoute({
        tags: [Tags.eventTypes],
        summary: "List an event type's category templates",
        description: adminScope,
        security: bearer,
        parameters: [pathParam("typeId", "Event type id.")],
        responses: {
          200: envelope("Categories", "categories", z.array(categorySchema)),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("manage:events"),
      async (c) => {
        const categories = await listCategoriesByEventTypeFn(
          { eventTypeId: c.req.param("typeId") },
          { categoryRepository: dependencies.categoryRepository },
        );
        return c.json({ categories });
      },
    )

    .post(
      "/event-types/:typeId/categories",
      describeRoute({
        tags: [Tags.eventTypes],
        summary: "Create a category template on an event type",
        description: adminScope,
        security: bearer,
        parameters: [pathParam("typeId", "Event type id.")],
        responses: {
          201: envelope("Created category", "category", categorySchema),
          400: errors[400](),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("manage:events"),
      validateJson(createCategoryBodySchema, "Невалидни данни за категория"),
      async (c) => {
        const category = await createCategoryFn(
          { eventTypeId: c.req.param("typeId"), ...c.req.valid("json") },
          { categoryRepository: dependencies.categoryRepository },
        );
        return c.json({ category }, 201);
      },
    );
}
