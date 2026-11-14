import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { exportProtocolsFn } from "../../app/export/protocols/exportProtocolsFn";
import { buildSampleTemplate } from "../../app/export/protocols/sampleTemplate";
import { getProtocolWarningsFn } from "../../app/export/protocols/protocolWarnings";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { requireAnyScope } from "../middleware/auth-middleware";
import {
  bearer,
  binaryResponse,
  errors,
  jsonResponse,
  pathParam,
  Tags,
  validateForm,
} from "../openapi/helpers";
import { protocolScopeWarningsSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

/** Largest template accepted. */
export const MAX_TEMPLATE_BYTES = 10 * 1024 * 1024;
/** Room for the form's other field and the multipart framing. */
const MAX_BODY_BYTES = MAX_TEMPLATE_BYTES + 64 * 1024;

const XLSX_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const scopeSchema = z
  .object({
    categoryId: z.uuid(),
    subcategoryId: z.uuid().nullable(),
    public: z.boolean(),
    internal: z.boolean(),
  })
  .refine((s) => s.public || s.internal, {
    message: "Изберете „Публично“ или „Вътрешно“ за всяка група",
  });

/** The `options` field of the export form (a JSON string). */
export const exportProtocolsOptionsSchema = z
  .object({
    /** false leaves the absent out of „Публичен“ and „Общ“; then `absentText` is not used. */
    includeAbsent: z.boolean().default(true),
    absentText: z.string().trim().max(100),
    scopes: z.array(scopeSchema).min(1),
  })
  .refine((o) => !o.includeAbsent || o.absentText.length > 0, {
    message: "Попълнете „Текст за неявилите се“",
    path: ["absentText"],
  });

const exportProtocolsFormSchema = z.object({
  /** The Protocol template, an .xlsx file. */
  template: z
    .file()
    .min(1, "Файлът е празен")
    .max(MAX_TEMPLATE_BYTES, "Файлът е твърде голям (най-много 10 MB)")
    .refine((f) => /\.xlsx$/i.test(f.name), "Шаблонът трябва да е .xlsx файл"),
  /** JSON: `{ includeAbsent, absentText, scopes: [{ categoryId, subcategoryId, public, internal }] }`. */
  options: z
    .string()
    .transform((text, ctx) => {
      try {
        return JSON.parse(text) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Настройките не са валиден JSON" });
        return z.NEVER;
      }
    })
    .pipe(exportProtocolsOptionsSchema),
});

/** `Content-Disposition: attachment` with an ASCII fallback and the RFC 5987 UTF-8 name. */
export function attachmentDisposition(filename: string): string {
  const fallback = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/** Protocols: the export dialog's warnings and the filled Excel template. */
export function protocolRoutes(dependencies: ServerDependencies) {
  const staff = requireAnyScope("scoring:admin", "scoring:coordinator");

  return new Hono<AppEnv>()
    .get(
      "/protocols/sample-template",
      describeRoute({
        tags: [Tags.protocols],
        summary: "A sample protocol template to download",
        description:
          "A generated Excel template with the three sheets and every marker " +
          "each allows, a placeholder header and picture. Requires " +
          "`scoring:admin` or `scoring:coordinator`.",
        security: bearer,
        responses: {
          200: binaryResponse("The sample Excel template", XLSX_TYPE),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      staff,
      async (c) => {
        c.header("Content-Type", XLSX_TYPE);
        c.header("Content-Disposition", attachmentDisposition("примерен-шаблон-протоколи.xlsx"));
        return c.body((await buildSampleTemplate()) as never, 200);
      },
    )
    .get(
      "/events/:eventId/protocols/warnings",
      describeRoute({
        tags: [Tags.protocols],
        summary: "Categories and age groups the protocol export offers, with warnings",
        description:
          "Every category + age group of the event with its participant count, " +
          "pending results, unfinished jury drafts and the no-current-phase " +
          "Top-N warning. Requires `scoring:admin` or `scoring:coordinator`.",
        security: bearer,
        parameters: [pathParam("eventId", "Event id.")],
        responses: {
          200: jsonResponse(
            "Warnings per category and age group",
            z.array(protocolScopeWarningsSchema),
          ),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Event"),
        },
      }),
      staff,
      async (c) => {
        const warnings = await getProtocolWarningsFn(
          { eventId: c.req.param("eventId") },
          dependencies,
        );
        return c.json(warnings, 200);
      },
    )
    .post(
      "/events/:eventId/protocols",
      describeRoute({
        tags: [Tags.protocols],
        summary: "Export protocols: fill the chosen Excel template with the results",
        description:
          "`multipart/form-data` with `template` (the .xlsx template, at most " +
          "10 MB) and `options` (JSON string: `{ includeAbsent, absentText, scopes: " +
          "[{ categoryId, subcategoryId | null, public, internal }] }`). " +
          "Returns the filled workbook; the file name is in `Content-Disposition`. " +
          "A template that cannot be filled gives 422 with every problem in " +
          "`issues`. Requires `scoring:admin` or `scoring:coordinator`.",
        security: bearer,
        parameters: [pathParam("eventId", "Event id.")],
        responses: {
          200: binaryResponse("The filled Excel workbook", XLSX_TYPE),
          400: errors[400]("Invalid form, options, or a category/age group not of the event"),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Event"),
          409: errors[409]("An age group asked for in a group category"),
          413: errors[413](),
          422: errors[422]("The template cannot be filled; `issues` lists why"),
        },
      }),
      staff,
      bodyLimit({
        maxSize: MAX_BODY_BYTES,
        onError: (c) =>
          c.json({ message: "Файлът е твърде голям (най-много 10 MB)" }, 413),
      }),
      validateForm(exportProtocolsFormSchema, "Невалиден шаблон или настройки"),
      async (c) => {
        const { template, options } = c.req.valid("form");
        const result = await exportProtocolsFn(
          {
            eventId: c.req.param("eventId"),
            template: new Uint8Array(await template.arrayBuffer()),
            includeAbsent: options.includeAbsent,
            absentText: options.absentText,
            scopes: options.scopes,
          },
          dependencies,
        );
        c.header("Content-Type", XLSX_TYPE);
        c.header("Content-Disposition", attachmentDisposition(result.filename));
        return c.body(result.buffer as never, 200);
      },
    );
}
