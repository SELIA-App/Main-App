import type { Hono } from "hono";
import { listSchoolsFn } from "../../app/school/listSchoolsFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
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
  app.get("/schools/cities", async (c) => {
    const cities = await dependencies.schoolRepository.listCities();
    return c.json({ cities });
  });

  app.get("/schools", async (c) => {
    const region = c.req.query("region");
    const city = c.req.query("city");
    const schools = await listSchoolsFn(
      { region: region || undefined, city: city || undefined },
      { schoolRepository: dependencies.schoolRepository },
    );
    return c.json({ schools });
  });
}
