import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { setRegistrationCertificateFn } from "../../app/registration/certificateFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { registrationSchema, setCertificateSchema } from "../../core";
import { requireAnyScope } from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  pathParam,
  Tags,
  validateJson,
} from "../openapi/helpers";
import type { AppEnv } from "../types";

export function certificateRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>().patch(
    "/registrations/:id/certificate",
    describeRoute({
      tags: [Tags.scoring],
      summary: "Set a registration's certificate flags",
      description:
        "Sets the written and/or handwritten certificate flag. Requires `scoring:certificates` or `scoring:admin`.",
      security: bearer,
      parameters: [pathParam("id", "Registration id.")],
      responses: {
        200: envelope(
          "Updated registration",
          "registration",
          registrationSchema,
        ),
        400: errors[400](),
        401: errors[401](),
        403: errors[403](),
        404: errors[404]("Registration"),
        409: errors[409]("Cancelled registrations cannot be edited"),
      },
    }),
    requireAnyScope("scoring:certificates", "scoring:admin"),
    validateJson(setCertificateSchema, "Невалидни данни за сертификат"),
    async (c) => {
      const registration = await setRegistrationCertificateFn(
        c.req.param("id"),
        c.req.valid("json"),
        { registrationRepository: dependencies.registrationRepository },
      );
      if (!registration) {
        return c.json({ message: "Регистрацията не е намерена" }, 404);
      }
      return c.json({ registration });
    },
  );
}
