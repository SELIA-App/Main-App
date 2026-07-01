import type { Hono } from "hono";
import { getHealthFn } from "../../app/system/getHealthFn";
import type { AppEnv } from "../types";

export function registerHealthRoutes(app: Hono<AppEnv>): void {
  app.get("/health", async (c) => {
    const health = await getHealthFn();
    return c.json(health);
  });
}
