import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { createSchoolFn } from "../../app/school/createSchoolFn";
import { listSchoolsFn } from "../../app/school/listSchoolsFn";
import { updateSchoolFn } from "../../app/school/updateSchoolFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  createSchoolInputSchema,
  schoolOperationStatusSchema,
  schoolSchema,
  updateSchoolInputSchema,
} from "../../core";
import { requireScopes } from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  pathParam,
  Tags,
  validateJson,
  validateQuery,
} from "../openapi/helpers";
import { schoolCitySchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

const adminScope = "Requires scope `manage:events`.";

/**
 * School reference data, used across registration and admin catalog.
 *  - `GET /schools/cities` returns distinct active { settlement, region } pairs (authenticated).
 *  - `GET /schools/types` returns the distinct school types in use (admin only).
 *  - `GET /schools` lists schools with optional filters (`region`, `city`, `search`, `status`);
 *    `includeId` also returns that school regardless of the filters (authenticated).
 *  - `POST /schools` creates a new school entry (admin only).
 *  - `PATCH /schools/:id` updates an existing school entry (admin only).
 */
export function schoolRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>()
    .get(
      "/schools/cities",
      describeRoute({
        tags: [Tags.schools],
        summary: "List distinct cities",
        description:
          "Distinct { settlement, region } pairs that power the city selector.",
        security: bearer,
        responses: {
          200: envelope("Cities", "cities", z.array(schoolCitySchema)),
          401: errors[401](),
        },
      }),
      async (c) => {
        const cities = await dependencies.schoolRepository.listCities();
        return c.json({ cities });
      },
    )

    .get(
      "/schools/types",
      describeRoute({
        tags: [Tags.schools],
        summary: "List school types",
        description: `${adminScope} Distinct school types currently used in the catalog, for the admin form.`,
        security: bearer,
        responses: {
          200: envelope("School types", "types", z.array(z.string())),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("manage:events"),
      async (c) => {
        const types = await dependencies.schoolRepository.listTypes();
        return c.json({ types });
      },
    )

    .get(
      "/schools",
      describeRoute({
        tags: [Tags.schools],
        summary: "List schools",
        description:
          "School catalog, optionally filtered by region, city, school type, search query, or operation status. `includeId` also returns that school regardless of the filters (e.g. a participant's current school that has since been closed).",
        security: bearer,
        responses: {
          200: envelope("Schools", "schools", z.array(schoolSchema)),
          401: errors[401](),
        },
      }),
      validateQuery(
        z.object({
          region: z.string().optional(),
          city: z.string().optional(),
          type: z.string().optional(),
          search: z.string().optional(),
          status: z
            .union([schoolOperationStatusSchema, z.literal("all")])
            .optional(),
          includeId: z.uuid().optional(),
        }),
      ),
      async (c) => {
        const { region, city, type, search, status, includeId } =
          c.req.valid("query");
        const schools = await listSchoolsFn(
          {
            region: region || undefined,
            city: city || undefined,
            type: type || undefined,
            search: search || undefined,
            status: status || undefined,
            includeId: includeId || undefined,
          },
          { schoolRepository: dependencies.schoolRepository },
        );
        return c.json({ schools });
      },
    )

    .post(
      "/schools",
      describeRoute({
        tags: [Tags.schools],
        summary: "Create school",
        description: `Create a new school entry. ${adminScope}`,
        security: bearer,
        responses: {
          201: envelope("Created school", "school", schoolSchema),
          400: errors[400](),
          401: errors[401](),
          403: errors[403](),
          409: errors[409]("Institution code (instid) already in use"),
        },
      }),
      requireScopes("manage:events"),
      validateJson(createSchoolInputSchema, "Невалидни данни за училище"),
      async (c) => {
        // Read-then-write (instid uniqueness check) → serializable.
        const input = c.req.valid("json");
        const school = await dependencies.unitOfWork.run(
          (scope) => createSchoolFn(input, scope),
          { isolationLevel: "serializable" },
        );
        return c.json({ school }, 201);
      },
    )

    .patch(
      "/schools/:id",
      describeRoute({
        tags: [Tags.schools],
        summary: "Update school",
        description: `Update a school entry. ${adminScope}`,
        security: bearer,
        parameters: [pathParam("id", "School id.")],
        responses: {
          200: envelope("Updated school", "school", schoolSchema),
          400: errors[400](),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("School"),
          409: errors[409]("Institution code (instid) already in use"),
        },
      }),
      requireScopes("manage:events"),
      validateJson(updateSchoolInputSchema, "Невалидни данни за училище"),
      async (c) => {
        // Read-then-write (instid uniqueness check) → serializable.
        const payload = { id: c.req.param("id"), input: c.req.valid("json") };
        const school = await dependencies.unitOfWork.run(
          (scope) => updateSchoolFn(payload, scope),
          { isolationLevel: "serializable" },
        );
        if (!school) {
          return c.json({ message: "Училището не е намерено" }, 404);
        }
        return c.json({ school });
      },
    );
}
