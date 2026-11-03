import { z } from "zod";
import {
  LogtoNotificationsNotConfiguredError,
  LogtoNotificationsUnavailableError,
  logtoNotificationOutcomeSchema,
  type ListLogtoNotificationsQuery,
  type LogtoNotificationLog,
  type LogtoNotificationPage,
} from "../../core";

export interface HttpLogtoNotificationLogConfig {
  /** Base URL of the webhooks-handler service; unset = not configured. */
  baseUrl?: string;
  /** Bearer token for it; unset = not configured. */
  token?: string;
  /** Per-request timeout in ms (default 10 000). */
  timeoutMs?: number;
}

/** snake_case wire shape of `GET <base>/audit-log`. */
const upstreamResponseSchema = z.object({
  entries: z.array(
    z.object({
      id: z.number().int(),
      received_at: z.string(),
      surface: z.enum(["connector", "hook"]),
      handler: z.string(),
      trigger: z.string().nullable(),
      subject: z.string().nullable(),
      logto_user_id: z.string().nullable(),
      outcome: logtoNotificationOutcomeSchema,
      detail: z.string().nullable(),
      duration_ms: z.number().int().nullable(),
      status_code: z.number().int(),
      app_sha: z.string().nullable(),
    }),
  ),
  total: z.number().int(),
  page: z.number().int(),
  size: z.number().int(),
});

/** The filter as upstream query parameters; repeated ones go once per value. */
function upstreamParams(filter: ListLogtoNotificationsQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.q) params.set("q", filter.q);
  if (filter.surface) params.set("surface", filter.surface);
  for (const handler of filter.handler ?? []) params.append("handler", handler);
  for (const trigger of filter.trigger ?? []) params.append("trigger", trigger);
  for (const outcome of filter.outcome ?? []) params.append("outcome", outcome);
  if (filter.from) params.set("from", filter.from);
  if (filter.to) params.set("to", filter.to);
  params.set("page", String(filter.page));
  params.set("size", String(filter.size));
  return params;
}

/**
 * LogtoNotificationLog backed by the webhooks-handler service's
 * `GET /audit-log` (bearer token). Upstream snake_case is mapped to camelCase;
 * handler/trigger values pass through as plain strings.
 */
export function createHttpLogtoNotificationLog(
  config: HttpLogtoNotificationLogConfig,
): LogtoNotificationLog {
  const timeoutMs = config.timeoutMs ?? 10_000;

  return {
    async search(
      filter: ListLogtoNotificationsQuery,
    ): Promise<LogtoNotificationPage> {
      if (!config.baseUrl || !config.token) {
        throw new LogtoNotificationsNotConfiguredError();
      }
      const url = new URL(`${config.baseUrl.replace(/\/+$/, "")}/audit-log`);
      url.search = upstreamParams(filter).toString();

      let body: unknown;
      try {
        const response = await fetch(url, {
          headers: { Authorization: `Bearer ${config.token}` },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) {
          const detail = await response.text().catch(() => "");
          throw new Error(`HTTP ${response.status}: ${detail}`);
        }
        body = await response.json();
      } catch (error) {
        throw new LogtoNotificationsUnavailableError(
          `Известията от Logto не могат да бъдат заредени (${
            error instanceof Error ? error.message : String(error)
          })`,
        );
      }

      const parsed = upstreamResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new LogtoNotificationsUnavailableError(
          "Известията от Logto не могат да бъдат заредени (неочакван отговор)",
        );
      }
      return {
        total: parsed.data.total,
        page: parsed.data.page,
        size: parsed.data.size,
        entries: parsed.data.entries.map((e) => ({
          id: e.id,
          receivedAt: e.received_at,
          surface: e.surface,
          handler: e.handler,
          trigger: e.trigger,
          subject: e.subject,
          logtoUserId: e.logto_user_id,
          outcome: e.outcome,
          detail: e.detail,
          durationMs: e.duration_ms,
          statusCode: e.status_code,
          appSha: e.app_sha,
        })),
      };
    },
  };
}
