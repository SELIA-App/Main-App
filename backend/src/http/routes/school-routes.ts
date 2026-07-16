import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { listSchoolsFn } from "../../app/school/listSchoolsFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { schoolSchema } from "../../core";
import { envelope, Tags, validateQuery } from "../openapi/helpers";
import { schoolCitySchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

/**
 * School reference data, needed to fill the registration form. Public — it's a
 * non-sensitive lookup catalog.
 *  - `GET /schools?city=<settlement>` or `?region=<region>` filters the list.
 *  - `GET /schools/cities` returns the distinct { settlement, region } pairs
 *    used to power the city selector in registration.
 */
export function schoolRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>()
    .get(
      "/schools/cities",
      describeRoute({
        tags: [Tags.schools],
        summary: "List distinct cities",
        description:
          "Distinct { settlement, region } pairs that power the city selector. Public.",
        responses: {
          200: envelope("Cities", "cities", z.array(schoolCitySchema)),
        },
      }),
      async (c) => {
        const cities = await dependencies.schoolRepository.listCities();
        return c.json({ cities });
      },
    )

    .get(
      "/schools",
      describeRoute({
        tags: [Tags.schools],
        summary: "List schools",
        description:
          "School catalog, optionally filtered by region or city. Public.",
        responses: {
          200: envelope("Schools", "schools", z.array(schoolSchema)),
        },
      }),
      validateQuery(
        z.object({
          region: z.string().optional(),
          city: z.string().optional(),
        }),
      ),
      async (c) => {
        const { region, city } = c.req.valid("query");
        const schools = await listSchoolsFn(
          { region: region || undefined, city: city || undefined },
          { schoolRepository: dependencies.schoolRepository },
        );
        return c.json({ schools });
      },
    );
}
