import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import { matchedRoutes, routePath } from "hono/route";
import type {
  AuditLogRepository,
  CategoryRepository,
  EventHotelRepository,
  LoggerService,
  RegistrationRepository,
  RoomRepository,
} from "../../core";
import type { AppEnv } from "../types";

interface Dependencies {
  auditLogRepository: AuditLogRepository;
  registrationRepository: RegistrationRepository;
  roomRepository: RoomRepository;
  eventHotelRepository: EventHotelRepository;
  categoryRepository?: CategoryRepository;
  loggerService: LoggerService;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const asUuid = (value: string | undefined): string | null =>
  value && UUID.test(value) ? value : null;

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Bodies larger than this are recorded as `{ truncated: true, bytes }`. */
const MAX_BODY_BYTES = 16_384;

/**
 * Self-service writes recorded **without their body**. Their personal data
 * belongs in Logto (or the registration row), not copied into an audit table.
 * The fact that the write happened, and by whom, is still recorded.
 * Paths are route patterns relative to the API mount.
 */
const BODY_NOT_RETAINED: { method: string; path: RegExp }[] = [
  { method: "*", path: /^\/events\/:eventId\/registrations\/me$/ },
  { method: "*", path: /^\/me(\/|$)/ },
  // A desk creating a participant: names, birthdate, e-mail and phone go to Logto.
  { method: "POST", path: /^\/events\/:eventId\/participants$/ },
  // The configured participant table carries the participants' data itself.
  { method: "POST", path: /^\/events\/:eventId\/export\/participant-table$/ },
  // The protocol export's body is a multipart form with the template file.
  { method: "POST", path: /^\/events\/:eventId\/protocols$/ },
];

/**
 * Writes recorded with only some fields of their body. An admin making an
 * account for a Team member or a juror: the e-mail and phone go to Logto, but
 * the names stay, so the history can say who the account is for.
 */
const BODY_FIELDS_RETAINED: { method: string; path: RegExp; fields: string[] }[] = [
  {
    method: "POST",
    path: /^\/events\/:eventId\/team\/accounts$/,
    fields: ["givenName", "familyName"],
  },
  { method: "POST", path: /^\/judges$/, fields: ["givenName", "familyName"] },
  // Jurors added from a CSV: the new accounts' names and the existing ids.
  {
    method: "POST",
    path: /^\/judges\/import$/,
    fields: ["create[].givenName", "create[].familyName", "existing"],
  },
  { method: "POST", path: /^\/accounts$/, fields: ["givenName", "familyName"] },
];

/**
 * Writes that are not recorded at all: POSTs that compute something without
 * changing state.
 */
const NOT_AUDITED: { method: string; path: RegExp }[] = [
  {
    method: "POST",
    path: /^\/events\/:eventId\/accommodation\/placement-preview$/,
  },
  // The check of a CSV of automatic points before anything is written.
  {
    method: "POST",
    path: /^\/events\/:eventId\/scores\/import\/preview$/,
  },
  // The check of a juror CSV before anything is made.
  { method: "POST", path: /^\/judges\/import\/preview$/ },
  // A read-only account lookup by e-mail or phone.
  {
    method: "POST",
    path: /^\/events\/:eventId\/participants\/lookup$/,
  },
  // The exact search for whoever takes a place (ADR 0011).
  {
    method: "POST",
    path: /^\/events\/:eventId\/substitution\/lookup$/,
  },
];

function matches(
  list: { method: string; path: RegExp }[],
  method: string,
  route: string,
): boolean {
  return list.some(
    (entry) =>
      (entry.method === "*" || entry.method === method) &&
      entry.path.test(route),
  );
}

/**
 * Only the named fields of a body; `list[].field` keeps that field of each
 * item of a list.
 */
function pick(record: Record<string, unknown>, fields: string[]): Record<string, unknown> {
  const kept: Record<string, unknown> = {};
  const nested = new Map<string, string[]>();
  for (const field of fields) {
    const [list, inner] = field.split("[].");
    if (inner) nested.set(list!, [...(nested.get(list!) ?? []), inner]);
    else if (field in record) kept[field] = record[field];
  }
  for (const [list, inner] of nested) {
    const items = record[list];
    if (!Array.isArray(items)) continue;
    kept[list] = items.map((item) =>
      item && typeof item === "object" ? pick(item as Record<string, unknown>, inner) : null,
    );
  }
  return kept;
}

async function readBody(
  c: { req: { json: () => Promise<unknown> } },
  fields?: string[],
): Promise<unknown> {
  // Hono caches the parsed body, so this re-reads what the validator already
  // parsed rather than consuming the stream a second time.
  const body = await c.req.json().catch(() => null);
  if (body === null || body === undefined) return null;
  if (fields) return typeof body === "object" ? pick(body as Record<string, unknown>, fields) : null;
  const bytes = JSON.stringify(body).length;
  return bytes > MAX_BODY_BYTES ? { truncated: true, bytes } : body;
}

/**
 * Which event and registration an entry is about, so the viewer can filter by
 * them. Taken from the path where the route names them; for the few staff
 * routes that address a row by its own id (`PATCH /registrations/:id`,
 * `/rooms/:roomId…`) the event is looked up, because "everything that happened
 * in this event" is the question the log exists to answer.
 */
async function resolveTarget(
  route: string,
  params: Record<string, string>,
  dependencies: Dependencies,
  c: Context<AppEnv>,
): Promise<{ eventId: string | null; registrationId: string | null }> {
  let eventId =
    asUuid(params.eventId) ??
    (route.startsWith("/events/:id") ? asUuid(params.id) : null);
  let registrationId =
    asUuid(params.registrationId) ??
    (route.startsWith("/registrations/:id") ? asUuid(params.id) : null);

  if (!eventId && registrationId) {
    const registration =
      await dependencies.registrationRepository.get(registrationId);
    eventId = registration?.eventId ?? null;
  }
  const roomId = asUuid(params.roomId);
  if (!eventId && roomId) {
    const room = await dependencies.roomRepository.get(roomId);
    const eventHotel = room
      ? await dependencies.eventHotelRepository.get(room.eventHotelId)
      : null;
    eventId = eventHotel?.eventId ?? null;
  }
  if (
    !eventId &&
    dependencies.categoryRepository &&
    route.startsWith("/categories/:id")
  ) {
    const catId = asUuid(params.id);
    if (catId) {
      const category = await dependencies.categoryRepository.get(catId);
      eventId = category?.eventId ?? null;
    }
  }

  // Self-service registration routes and event creation return the entity in the response
  if ((!registrationId || !eventId) && c.res.status < 400) {
    try {
      const cloned = await c.res.clone().json().catch(() => null);
      if (cloned && typeof cloned === "object") {
        const reg = (
          cloned as { registration?: { id?: unknown; eventId?: unknown } }
        ).registration;
        if (
          !registrationId &&
          reg &&
          typeof reg.id === "string" &&
          asUuid(reg.id)
        ) {
          registrationId = reg.id;
        }
        if (
          !eventId &&
          reg &&
          typeof reg.eventId === "string" &&
          asUuid(reg.eventId)
        ) {
          eventId = reg.eventId;
        }
        const ev = (cloned as { event?: { id?: unknown } }).event;
        if (!eventId && ev && typeof ev.id === "string" && asUuid(ev.id)) {
          eventId = ev.id;
        }
      }
    } catch {
      // Response body stream cannot be parsed as JSON, ignore
    }
  }

  return { eventId, registrationId };
}

/**
 * The audit trail (legacy "Дневник на действията"), applied once for the whole
 * API right after authentication. Like the auth gate it is **default-on**:
 * every successful authenticated write is recorded, so a new route is audited
 * without anyone remembering to call a logger. Reads, failed requests (4xx/5xx)
 * and anonymous requests are not recorded, nor is a write whose handler set
 * `auditSkip` because it changed nothing.
 *
 * The entry is written after the handler has produced its response. A failure
 * to record is logged and swallowed — the change it describes has already been
 * committed, and failing the request would only make the caller retry it.
 */
export function createAuditMiddleware(dependencies: Dependencies) {
  const { auditLogRepository, loggerService } = dependencies;

  return createMiddleware<AppEnv>(async (c, next) => {
    await next();

    const method = c.req.method;
    const principal = c.get("principal");
    if (!MUTATING_METHODS.has(method) || !principal) return;
    if (c.res.status >= 400) return;
    if (c.get("auditSkip")) return;

    // Prefer the matched route matching the mutating method to avoid picking up
    // trailing catch-all middlewares (like production SPA serveStatic "/*").
    const matched =
      matchedRoutes(c).find(
        (r) => r.method === method && r.path !== "/*" && !r.path.endsWith("/*"),
      )?.path ?? routePath(c);
    const route = matched.replace(/^\/api(?=\/|$)/, "") || "/";
    if (matches(NOT_AUDITED, method, route)) return;

    const params = c.req.param() as Record<string, string>;
    try {
      const target = await resolveTarget(route, params, dependencies, c);
      await auditLogRepository.record({
        ...target,
        actorSubject: principal.subject,
        actorKind: principal.type,
        method,
        route,
        params,
        body: matches(BODY_NOT_RETAINED, method, route)
          ? null
          : await readBody(
              c,
              BODY_FIELDS_RETAINED.find((entry) => matches([entry], method, route))
                ?.fields,
            ),
        status: c.res.status,
      });
    } catch (error) {
      loggerService.error({
        message: "Failed to record audit entry",
        requestId: c.get("requestContext")?.requestId,
        method,
        route,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });
}
