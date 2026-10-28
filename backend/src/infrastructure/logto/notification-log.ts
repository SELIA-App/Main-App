import { z } from "zod";
import {
  LogtoNotificationsNotConfiguredError,
  LogtoNotificationsUnavailableError,
  logtoNotificationOutcomeSchema,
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
      event: z.string().nullable(),
      subject: z.string().nullable(),
      logto_user_id: z.string().nullable(),
      outcome: logtoNotificationOutcomeSchema,
      detail: z.string().nullable(),
      duration_ms: z.number().int().nullable(),
      status_code: z.number().int(),
      app_sha: z.string().nullable(),
    }),
  ),
  truncated: z.boolean(),
});

/**
 * LogtoNotificationLog backed by the webhooks-handler service's
 * `GET /audit-log` (bearer token). Upstream snake_case is mapped to camelCase;
 * handler/event values pass through as plain strings.
 */
export function createHttpLogtoNotificationLog(
  config: HttpLogtoNotificationLogConfig,
): LogtoNotificationLog {
  const timeoutMs = config.timeoutMs ?? 10_000;

  return {
    async search(query?: string): Promise<LogtoNotificationPage> {
      if (!config.baseUrl || !config.token) {
        throw new LogtoNotificationsNotConfiguredError();
      }
      const url = new URL(`${config.baseUrl.replace(/\/+$/, "")}/audit-log`);
      if (query) url.searchParams.set("q", query);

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
        truncated: parsed.data.truncated,
        entries: parsed.data.entries.map((e) => ({
          id: e.id,
          receivedAt: e.received_at,
          surface: e.surface,
          handler: e.handler,
          event: e.event,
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
