import type { Hono } from "hono";
import { listSchoolsFn } from "../../app/school/listSchoolsFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import type { AppEnv } from "../types";

/**
 * School reference data, needed to fill the registration form. Public — it's a
 * non-sensitive lookup catalog. Optional `?region=` filter.
 */
export function registerSchoolRoutes(
  app: Hono<AppEnv>,
  dependencies: ServerDependencies,
): void {
  app.get("/schools", async (c) => {
    const region = c.req.query("region");
    const schools = await listSchoolsFn(
      { region: region || undefined },
      { schoolRepository: dependencies.schoolRepository },
    );
    return c.json({ schools });
  });
}
