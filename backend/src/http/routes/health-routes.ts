import type { Hono } from "hono";
import { getHealthFn } from "../../app/system/getHealthFn";
import type { AppEnv } from "../types";

export function registerHealthRoutes(app: Hono<AppEnv>): void {
  app.get("/health", (c) => {
    return c.json(getHealthFn());
  });
}
