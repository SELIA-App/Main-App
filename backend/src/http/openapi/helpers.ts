import { resolver, type ResolverReturnType, validator } from "hono-openapi";
import type { ZodType } from "zod";
import { z } from "zod";
import { errorSchema, errorWithIssuesSchema } from "./schemas";

/**
 * Small builders that keep the per-route `describeRoute(...)` annotations
 * readable, plus the `validateJson` request-body validator. Everything funnels
 * through the Zod schemas, so both validation and the OpenAPI document derive
 * from the same source — neither can drift from what the code enforces/returns.
 */

/** OpenAPI tag names — one per bounded area, used to group the operations. */
export const Tags = {
  system: "System",
  invoice: "Invoice",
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
  turnIn: "Work submission",
  accommodation: "Accommodation (admin)",
  accommodationHotel: "Accommodation (hotel)",
  accommodationOps: "Accommodation (bus & arrivals)",
  audit: "Audit log",
  accounts: "Accounts",
  logtoNotifications: "Logto notifications",
  schedule: "Schedule",
  team: "Event team",
  workDeclarations: "Work declarations",
  protocols: "Protocols (export)",
} as const;

/** Bearer (Logto access token) security requirement for protected routes. */
export const bearer = [{ bearerAuth: [] as string[] }];

/**
 * A JSON response with a body described by `schema`.
 *
 * The return type is annotated explicitly (rather than inferred) so declaration
 * emit references hono-openapi's exported {@link ResolverReturnType} by name
 * instead of leaking its internal `StandardSchemaV1` types — which would break
 * the bundled `ApiType` d.ts the frontend RPC client consumes. This value only
 * feeds `describeRoute` metadata, so it never appears in `ApiType` itself.
 */
export function jsonResponse(
  description: string,
  schema: ZodType,
): {
  description: string;
  content: { "application/json": { schema: ResolverReturnType } };
} {
  return {
    description,
    content: { "application/json": { schema: resolver(schema) } },
  };
}

/** A JSON response wrapping `schema` under a single `key` (the API's envelope). */
export function envelope(description: string, key: string, schema: ZodType) {
  return jsonResponse(description, z.object({ [key]: schema }));
}

/** A binary response (e.g. file download). */
export function binaryResponse(
  description: string,
  contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
) {
  return {
    description,
    content: {
      [contentType]: {
        schema: {
          type: "string" as const,
          format: "binary",
        },
      },
    },
  };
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
  message = "Невалидни данни в заявката",
) {
  return validator("json", schema, (result, c) => {
    if (result.success) return undefined;
    return c.json({ message, issues: result.error }, 400);
  });
}

/**
 * Validate query parameters against `schema` AND document them in OpenAPI.
 *
 * The query counterpart of {@link validateJson}: `hono-openapi`'s validator runs
 * the schema at runtime (read with `c.req.valid("query")`) and adds the query
 * parameters to the generated spec — so, as with `validateJson`, don't also list
 * them via `queryParam(...)` in `describeRoute`. Typing the query here is also
 * what lets the frontend Hono RPC client pass `{ query: … }`.
 */
export function validateQuery<T extends ZodType>(
  schema: T,
  message = "Невалидни параметри на заявката",
) {
  return validator("query", schema, (result, c) => {
    if (result.success) return undefined;
    return c.json({ message, issues: result.error }, 400);
  });
}

/**
 * Validate a `multipart/form-data` (or urlencoded) body against `schema` AND
 * document it in OpenAPI. The form counterpart of {@link validateJson}: read
 * with `c.req.valid("form")`; a file field is `z.file()` (documented as a
 * binary string). On failure: the standard 400 `{ message, issues }`.
 */
export function validateForm<T extends ZodType>(
  schema: T,
  message = "Невалидни данни в заявката",
) {
  return validator("form", schema, (result, c) => {
    if (result.success) return undefined;
    return c.json({ message, issues: result.error }, 400);
  });
}

/**
 * Validate route parameters against `schema` AND document them in OpenAPI.
 *
 * The path-parameter counterpart of {@link validateJson} and {@link validateQuery}:
 * runs `hono-openapi`'s validator for the "param" target at runtime (read with
 * `c.req.valid("param")`) and adds parameter constraints to the generated spec.
 * On failure it returns this API's standard 400 shape, `{ message, issues }`.
 */
export function validateParam<T extends ZodType>(
  schema: T,
  message = "Невалиден адрес на заявката",
) {
  return validator("param", schema, (result, c) => {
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
  413: (why = "Request body too large") => jsonResponse(why, errorSchema),
  422: (why = "The file cannot be processed") =>
    jsonResponse(why, errorWithIssuesSchema),
  409: (why = "Conflict") => jsonResponse(why, errorSchema),
  500: (why = "Server error") => jsonResponse(why, errorSchema),
  502: (why = "Upstream service failed") => jsonResponse(why, errorSchema),
  503: (why = "Service not configured") => jsonResponse(why, errorSchema),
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
