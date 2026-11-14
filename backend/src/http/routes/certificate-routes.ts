import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { setRegistrationCertificateFn } from "../../app/registration/certificateFns";
import { listCertificateChangesFn } from "../../app/shared/liveChangesFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  certificateChangesSchema,
  liveChangesQuerySchema,
  registrationResponseSchema,
  toRegistrationResponse,
  setCertificateSchema,
} from "../../core";
import { requireAnyScope } from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  jsonResponse,
  pathParam,
  Tags,
  validateJson,
  validateQuery,
} from "../openapi/helpers";
import type { AppEnv } from "../types";

export function certificateRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>()
    .get(
      "/events/:eventId/certificates/changes",
      describeRoute({
        tags: [Tags.scoring],
        summary: "Certificate changes since the last poll",
        description:
          "What the certificates page polls instead of reloading the participant list: per registration only `active`, `attended` and its `participations` (id, `isMain`, category, division and `certificateStatus` each), for the registrations changed (registration or arrival) since `since` (with a 10 s overlap; every one without `since`). `cursor` is the next `since`. Requires `scoring:certificates` or `scoring:admin`.",
        security: bearer,
        parameters: [pathParam("eventId", "Event id.")],
        responses: {
          200: jsonResponse("Changes", certificateChangesSchema),
          400: errors[400]("Invalid query"),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireAnyScope("scoring:certificates", "scoring:admin"),
      validateQuery(liveChangesQuerySchema, "Невалидни параметри"),
      async (c) => {
        const { since } = c.req.valid("query");
        return c.json(
          await listCertificateChangesFn(
            {
              eventId: c.req.param("eventId"),
              since: since ? new Date(since) : undefined,
              now: new Date(),
            },
            dependencies,
          ),
        );
      },
    )
    .patch(
    "/registrations/:id/certificate",
    describeRoute({
      tags: [Tags.scoring],
      summary: "Set a participation's certificate: not written, written, handwritten or not needed",
      description:
        "Sets `certificateStatus` (`not_written`, `written`, `handwritten` or `not_needed`) on one participation of the registration: the one in `categoryId`, or the main participation (a non-student's certificate for taking part) when it is absent. Requires `scoring:certificates` or `scoring:admin`.",
      security: bearer,
      parameters: [pathParam("id", "Registration id.")],
      responses: {
        200: envelope(
          "Updated registration",
          "registration",
          registrationResponseSchema,
        ),
        400: errors[400](),
        401: errors[401](),
        403: errors[403](),
        404: errors[404]("Registration"),
        409: errors[409](
          "Cancelled registrations cannot be edited, or the person is not in that category",
        ),
      },
    }),
    requireAnyScope("scoring:certificates", "scoring:admin"),
    validateJson(setCertificateSchema, "Невалидни данни за сертификат"),
    async (c) => {
      const registration = await setRegistrationCertificateFn(
        c.req.param("id"),
        c.req.valid("json"),
        dependencies,
      );
      if (!registration) {
        return c.json({ message: "Регистрацията не е намерена" }, 404);
      }
      return c.json({ registration: toRegistrationResponse(registration) });
    },
  );
}
