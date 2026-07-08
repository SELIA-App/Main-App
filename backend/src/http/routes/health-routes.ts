import type { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { getHealthFn } from "../../app/system/getHealthFn";
import { jsonResponse, Tags } from "../openapi/helpers";
import { healthSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

export function registerHealthRoutes(app: Hono<AppEnv>): void {
  app.get(
    "/health",
    describeRoute({
      tags: [Tags.system],
      summary: "Liveness + build info",
      description: "Public health check with CI-stamped build metadata.",
      responses: { 200: jsonResponse("Service is up", healthSchema) },
    }),
    (c) => {
      return c.json(getHealthFn());
    },
  );
}
