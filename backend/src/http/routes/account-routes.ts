import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { listEmptyAccountsFn } from "../../app/participant/listEmptyAccountsFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { requireScopes } from "../middleware/auth-middleware";
import { envelope, errors, bearer, Tags } from "../openapi/helpers";
import { emptyAccountSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

export function accountRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>().get(
    "/accounts/empty",
    describeRoute({
      tags: [Tags.accounts],
      summary: "List empty accounts",
      description:
        "Lists Logto accounts with no registration for any event, excluding " +
        "staff accounts. Requires `system:admin`.",
      security: bearer,
      responses: {
        200: envelope(
          "Accounts without any registration",
          "accounts",
          emptyAccountSchema.array(),
        ),
        401: errors[401](),
        403: errors[403](),
        500: errors[500](),
      },
    }),
    requireScopes("system:admin"),
    async (c) => {
      const accounts = await listEmptyAccountsFn({
        participantDirectory: dependencies.participantDirectory,
        registrationRepository: dependencies.registrationRepository,
      });
      return c.json({ accounts });
    },
  );
}
