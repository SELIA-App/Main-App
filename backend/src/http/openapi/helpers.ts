import { resolver, validator } from "hono-openapi";
import type { ZodType } from "zod";
import { z } from "zod";
import { errorSchema } from "./schemas";

/**
 * Small builders that keep the per-route `describeRoute(...)` annotations
 * readable, plus the `validateJson` request-body validator. Everything funnels
 * through the Zod schemas, so both validation and the OpenAPI document derive
 * from the same source — neither can drift from what the code enforces/returns.
 */

/** OpenAPI tag names — one per bounded area, used to group the operations. */
export const Tags = {
  system: "System",
  me: "Me",
  eventTypes: "Event types",
  events: "Events",
  categories: "Categories",
  registrations: "Registrations",
  schools: "Schools",
  scoring: "Scoring (jury)",
  scoringConfig: "Scoring config",
  scoringResults: "Scoring results",
  scoringIngest: "Scoring ingest",
} as const;

/** Bearer (Logto access token) security requirement for protected routes. */
export const bearer = [{ bearerAuth: [] as string[] }];

/** A JSON response with a body described by `schema`. */
export function jsonResponse(description: string, schema: ZodType) {
  return {
    description,
    content: { "application/json": { schema: resolver(schema) } },
  };
}

/** A JSON response wrapping `schema` under a single `key` (the API's envelope). */
export function envelope(description: string, key: string, schema: ZodType) {
  return jsonResponse(description, z.object({ [key]: schema }));
}

/**
 * Validate a JSON request body against `schema` AND document it in OpenAPI.
 *
 * This is `hono-openapi`'s OpenAPI-aware validator: it runs the schema at
 * runtime (read the result with `c.req.valid("json")`) and, because the same
 * middleware carries the schema, the request body is added to the generated
 * spec automatically — no separate annotation needed.
 *
 * On failure it returns this API's standard 400 shape, `{ message, issues }`,
 * with `message` overridable per route.
 */
export function validateJson<T extends ZodType>(
  schema: T,
  message = "Invalid request body",
) {
  return validator("json", schema, (result, c) => {
    if (result.success) return undefined;
    return c.json({ message, issues: result.error }, 400);
  });
}

/** 204 No Content. */
export const noContent = { description: "No content" };

/** Standard error responses, reused across routes. */
export const errors = {
  400: (why = "Invalid request body") => jsonResponse(why, errorSchema),
  401: () => jsonResponse("Missing or invalid access token", errorSchema),
  403: (why = "Insufficient scope or wrong principal type") =>
    jsonResponse(why, errorSchema),
  404: (what = "Resource") => jsonResponse(`${what} not found`, errorSchema),
  409: (why = "Conflict") => jsonResponse(why, errorSchema),
};

type ParamIn = "path" | "query";

/** An OpenAPI parameter (string-typed by default). */
export function param(
  name: string,
  where: ParamIn,
  description: string,
  options: { required?: boolean; schema?: Record<string, unknown> } = {},
) {
  return {
    name,
    in: where,
    description,
    required: options.required ?? where === "path",
    schema: options.schema ?? { type: "string" },
  };
}

/** Shorthand for a required path parameter. */
export const pathParam = (name: string, description: string) =>
  param(name, "path", description);

/** Shorthand for an optional query parameter. */
export const queryParam = (
  name: string,
  description: string,
  schema?: Record<string, unknown>,
) => param(name, "query", description, { required: false, schema });
