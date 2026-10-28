import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { listLogtoNotificationsFn } from "../../app/system/listLogtoNotificationsFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  listLogtoNotificationsQuerySchema,
  logtoNotificationPageViewSchema,
} from "../../core";
import { requireScopes } from "../middleware/auth-middleware";
import {
  bearer,
  errors,
  jsonResponse,
  Tags,
  validateQuery,
} from "../openapi/helpers";
import type { AppEnv } from "../types";

/** Read side of the notification log kept by the webhooks-handler service. */
export function logtoNotificationRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>().get(
    "/logto-notifications",
    describeRoute({
      tags: [Tags.logtoNotifications],
      summary: "Browse the e-mails, SMS and webhooks Logto sent through us",
      description:
        "Requires `system:admin`. Proxies the webhooks-handler service's " +
        "`/audit-log`. Without `q`: the latest 100 entries, newest first. " +
        "With `q` (3+ characters; an e-mail, a phone or a Logto user id): the " +
        "entries of that user or whose recipient contains `q`, up to 1000 " +
        "(`truncated` is true when capped). A phone-like `q` is reduced to " +
        "its digits. Each entry carries the Logto display name of its user " +
        "(`userName`), null when unknown. 503 when `LOGTO_CONNECTORS_URL` / " +
        "`LOGTO_CONNECTORS_TOKEN` are not set; 502 when the service fails.",
      security: bearer,
      responses: {
        200: jsonResponse("The entries", logtoNotificationPageViewSchema),
        400: errors[400]("Invalid query parameters"),
        401: errors[401](),
        403: errors[403]("Missing the `system:admin` scope"),
        502: errors[502](
          "The notification service is unreachable or answered unexpectedly",
        ),
        503: errors[503]("The notification service is not configured"),
      },
    }),
    requireScopes("system:admin"),
    validateQuery(
      listLogtoNotificationsQuerySchema,
      "Невалидни параметри за известията",
    ),
    async (c) =>
      c.json(
        await listLogtoNotificationsFn(c.req.valid("query"), {
          logtoNotificationLog:
            dependencies.serviceHost.getLogtoNotificationLog(),
          participantDirectory: dependencies.participantDirectory,
        }),
      ),
  );
}
