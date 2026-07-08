import type { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { listSchoolsFn } from "../../app/school/listSchoolsFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { schoolSchema } from "../../core";
import { envelope, queryParam, Tags } from "../openapi/helpers";
import { schoolCitySchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

/**
 * School reference data, needed to fill the registration form. Public — it's a
 * non-sensitive lookup catalog.
 *  - `GET /schools?city=<settlement>` or `?region=<region>` filters the list.
 *  - `GET /schools/cities` returns the distinct { settlement, region } pairs
 *    used to power the city selector in registration.
 */
export function registerSchoolRoutes(
  app: Hono<AppEnv>,
  dependencies: ServerDependencies,
): void {
  app.get(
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
  );

  app.get(
    "/schools",
    describeRoute({
      tags: [Tags.schools],
      summary: "List schools",
      description:
        "School catalog, optionally filtered by region or city. Public.",
      parameters: [
        queryParam("region", "Filter by region."),
        queryParam("city", "Filter by settlement (city)."),
      ],
      responses: { 200: envelope("Schools", "schools", z.array(schoolSchema)) },
    }),
    async (c) => {
      const region = c.req.query("region");
      const city = c.req.query("city");
      const schools = await listSchoolsFn(
        { region: region || undefined, city: city || undefined },
        { schoolRepository: dependencies.schoolRepository },
      );
      return c.json({ schools });
    },
  );
}
