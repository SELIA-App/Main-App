import { Hono, type MiddlewareHandler } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import {
  createEntryFn,
  moveEntryFn,
  purgeEntryFn,
  restoreEntryFn,
  setDayHiddenFn,
  setEntryHiddenFn,
  setEntryOwnersFn,
  updateEntryFn,
  withdrawEntryFn,
} from "../../app/schedule/entryFns";
import {
  createLocationFn,
  deleteLocationFn,
  listLocationsFn,
  updateLocationFn,
} from "../../app/schedule/locationFns";
import { copyScheduleFn, getCopySourceFn } from "../../app/schedule/copyFns";
import { exportScheduleFn } from "../../app/schedule/exportFns";
import { getScheduleFn, updateScheduleFn } from "../../app/schedule/scheduleFns";
import { getEntryHistoryFn } from "../../app/schedule/historyFns";
import { getPortalScheduleFn } from "../../app/schedule/portalFns";
import { listScheduleStaffFn } from "../../app/schedule/staffFns";
import { getMyTasksFn, getWorkloadFn } from "../../app/schedule/taskFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  createScheduleEntryBodySchema,
  copyScheduleBodySchema,
  createScheduleLocationBodySchema,
  moveScheduleEntryBodySchema,
  portalScheduleSchema,
  scheduleCopyResultSchema,
  scheduleCopySourceQuerySchema,
  scheduleCopySourceSchema,
  restoreScheduleEntryBodySchema,
  scheduleDateSchema,
  scheduleEntryGuardQuerySchema,
  scheduleEntryHistoryItemSchema,
  scheduleEntryViewSchema,
  scheduleLocationSchema,
  scheduleLocationUsageSchema,
  scheduleMyTasksSchema,
  scheduleSchema,
  scheduleStaffSchema,
  scheduleViewSchema,
  scheduleWorkloadQuerySchema,
  scheduleWorkloadSchema,
  setScheduleDayHiddenBodySchema,
  setScheduleEntryHiddenBodySchema,
  setScheduleEntryOwnersBodySchema,
  updateScheduleBodySchema,
  updateScheduleEntryBodySchema,
  updateScheduleLocationBodySchema,
} from "../../core";
import { requireScopes, requireUser } from "../middleware/auth-middleware";
import {
  bearer,
  binaryResponse,
  envelope,
  errors,
  jsonResponse,
  noContent,
  pathParam,
  Tags,
  validateJson,
  validateParam,
  validateQuery,
} from "../openapi/helpers";
import { bodyEtag, ifNoneMatchHits } from "../etag";
import type { AppEnv } from "../types";

const T = Tags.schedule;
const adminScope = "Requires `schedule:admin`.";
const authErrors = { 401: errors[401](), 403: errors[403]() };

const eventParams = z.object({ eventId: z.uuid() });
const entryParams = eventParams.extend({ entryId: z.uuid() });
const locationParams = eventParams.extend({ locationId: z.uuid() });
const dayParams = eventParams.extend({ date: scheduleDateSchema });

const eventIdParam = pathParam("eventId", "Event id.");
const entryIdParam = pathParam("entryId", "Schedule entry id.");
const locationIdParam = pathParam("locationId", "Location id.");

/** Every response an entry write can produce besides success. */
const entryWriteErrors = {
  400: errors[400](),
  ...authErrors,
  404: errors[404]("Entry"),
  409: errors[409](
    "The entry changed since the client read it, is withdrawn, or the timeline is locked",
  ),
};

/**
 * The Schedule (ADR 0004): one per event, edited live by `schedule:admin`,
 * read by Staff and jurors (the SPA's Portal route is a later step). Writes
 * to an entry carry the `updatedAt` the client last saw (optimistic locking).
 */
export function scheduleRoutes(dependencies: ServerDependencies) {
  const admin = requireScopes("schedule:admin");
  const { unitOfWork, clock, participantDirectory } = dependencies;
  /** Entry writes read-check-write, so they run serializable. */
  const serializable = { isolationLevel: "serializable" } as const;

  /**
   * Every write under the Schedule clears the event's cached snapshot. It runs
   * after the handler (so after the write has committed), and also on a failed
   * write, where it is harmless.
   */
  const clearCacheOnWrite: MiddlewareHandler<AppEnv> = async (c, next) => {
    try {
      await next();
    } finally {
      if (c.req.method !== "GET" && c.req.method !== "HEAD") {
        const eventId = c.req.param("eventId");
        if (eventId) dependencies.scheduleCache.invalidate(eventId);
      }
    }
  };

  return new Hono<AppEnv>()
    .use("/events/:eventId/schedule", clearCacheOnWrite)
    .use("/events/:eventId/schedule/*", clearCacheOnWrite)

    .get(
      "/events/:eventId/schedule",
      describeRoute({
        tags: [T],
        summary: "Get the Schedule as the caller reads it",
        description:
          "Staff get everything (hidden, withdrawn, notes, owners); a juror gets the non-hidden entries for the jury or for everyone, and only while the Schedule is visible. Any other caller gets 403. The response carries a strong `ETag` of its body; a matching `If-None-Match` gets 304 with no body.",
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          200: envelope("The Schedule", "schedule", scheduleViewSchema),
          304: { description: "Not modified: `If-None-Match` matches the ETag" },
          400: errors[400]("Invalid route parameters"),
          ...authErrors,
          404: errors[404]("Event"),
        },
      }),
      requireUser(),
      validateParam(eventParams),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const schedule = await getScheduleFn(
          { eventId, principal: c.get("principal") },
          dependencies,
        );
        const etag = bodyEtag(JSON.stringify({ schedule }));
        c.header("ETag", etag);
        c.header("Cache-Control", "private, no-cache");
        if (ifNoneMatchHits(c.req.header("If-None-Match"), etag)) {
          return c.body(null, 304);
        }
        return c.json({ schedule });
      },
    )

    .get(
      "/me/events/:eventId/schedule",
      describeRoute({
        tags: [T],
        summary: "Get the Schedule as a participant reads it in the Portal",
        description:
          "Tabs of days: `mine` (the caller's own Audiences, from the roles of their non-cancelled registrations) and, unless the caller is a student, `students`. Only while the Schedule is visible; hidden and out-of-period entries, notes, owners and the Locations list are never included. 404 when the caller has no non-cancelled registration for the event or the Schedule is not visible.",
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          200: envelope("The Portal Schedule", "schedule", portalScheduleSchema),
          304: { description: "Not modified: `If-None-Match` matches the ETag" },
          400: errors[400]("Invalid route parameters"),
          401: errors[401](),
          404: errors[404]("Schedule"),
        },
      }),
      requireUser(),
      validateParam(eventParams),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const schedule = await getPortalScheduleFn(
          { eventId, subject: c.get("principal").subject },
          dependencies,
        );
        const etag = bodyEtag(JSON.stringify({ schedule }));
        c.header("ETag", etag);
        c.header("Cache-Control", "private, no-cache");
        if (ifNoneMatchHits(c.req.header("If-None-Match"), etag)) {
          return c.body(null, 304);
        }
        return c.json({ schedule });
      },
    )

    .get(
      "/events/:eventId/schedule/staff",
      describeRoute({
        tags: [T],
        summary: "List the Staff an entry's Owner can be",
        description: `Users whose Logto roles grant a backoffice permission other than only \`scoring:jury\`. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          200: envelope("Staff", "staff", z.array(scheduleStaffSchema)),
          400: errors[400]("Invalid route parameters"),
          ...authErrors,
        },
      }),
      admin,
      validateParam(eventParams),
      async (c) => {
        const staff = await listScheduleStaffFn({
          participantDirectory: dependencies.participantDirectory,
        });
        return c.json({ staff });
      },
    )

    .get(
      "/events/:eventId/schedule/my-tasks",
      describeRoute({
        tags: [T],
        summary: "The caller's own entries (\"Моите задачи\")",
        description:
          "The entries the caller is an Owner of, by date and time, with the Task, the entries they overlap, and withdrawn entries until their date has passed. Staff only: any other caller gets 403. The body is `{ days }` with no envelope.",
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          200: jsonResponse(
            "The caller's entries by date",
            scheduleMyTasksSchema,
          ),
          400: errors[400]("Invalid route parameters"),
          ...authErrors,
          404: errors[404]("Event"),
        },
      }),
      requireUser(),
      validateParam(eventParams),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const result = await getMyTasksFn(
          { eventId, principal: c.get("principal") },
          dependencies,
        );
        return c.json(result);
      },
    )

    .get(
      "/events/:eventId/schedule/workload",
      describeRoute({
        tags: [T],
        summary: "Busy time per Owner",
        description:
          "Each Owner's merged busy intervals per date and their totals; overlapping or touching entries count once, untimed and withdrawn entries are left out, hidden ones are included. Owners sorted by name. Optional `date` narrows to one date. Staff only: any other caller gets 403. The body is `{ owners }` with no envelope.",
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          200: jsonResponse("Busy time per Owner", scheduleWorkloadSchema),
          400: errors[400]("Invalid route parameters or query"),
          ...authErrors,
          404: errors[404]("Event"),
        },
      }),
      requireUser(),
      validateParam(eventParams),
      validateQuery(scheduleWorkloadQuerySchema),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const { date } = c.req.valid("query");
        const result = await getWorkloadFn(
          { eventId, principal: c.get("principal"), date },
          dependencies,
        );
        return c.json(result);
      },
    )

    .patch(
      "/events/:eventId/schedule",
      describeRoute({
        tags: [T],
        summary: "Change the Schedule's visible flag or timeline lock",
        description: adminScope,
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          200: envelope("The Schedule", "schedule", scheduleSchema),
          400: errors[400](),
          ...authErrors,
          404: errors[404]("Event"),
        },
      }),
      admin,
      validateParam(eventParams),
      validateJson(updateScheduleBodySchema, "Невалидни настройки на програмата"),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const schedule = await updateScheduleFn(
          { eventId, input: c.req.valid("json") },
          dependencies,
        );
        return c.json({ schedule });
      },
    )

    // --- Entries -------------------------------------------------------------
    .post(
      "/events/:eventId/schedule/entries",
      describeRoute({
        tags: [T],
        summary: "Create an entry",
        description: adminScope,
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          201: envelope("The entry", "entry", scheduleEntryViewSchema),
          400: errors[400](),
          ...authErrors,
          404: errors[404]("Event"),
        },
      }),
      admin,
      validateParam(eventParams),
      validateJson(createScheduleEntryBodySchema, "Невалиден запис"),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const entry = await unitOfWork.run((scope) =>
          createEntryFn(
            { eventId, actor: c.get("principal").subject, input: c.req.valid("json") },
            { ...scope, clock, participantDirectory },
          ),
        );
        return c.json({ entry }, 201);
      },
    )

    .patch(
      "/events/:eventId/schedule/entries/:entryId",
      describeRoute({
        tags: [T],
        summary: "Edit an entry",
        description: `Carries \`expectedUpdatedAt\`; a stale one is refused with 409. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam, entryIdParam],
        responses: {
          200: envelope("The entry", "entry", scheduleEntryViewSchema),
          ...entryWriteErrors,
        },
      }),
      admin,
      validateParam(entryParams),
      validateJson(updateScheduleEntryBodySchema, "Невалиден запис"),
      async (c) => {
        const { eventId, entryId } = c.req.valid("param");
        const entry = await unitOfWork.run(
          (scope) =>
            updateEntryFn(
              { eventId, entryId, actor: c.get("principal").subject, input: c.req.valid("json") },
              { ...scope, clock, participantDirectory },
            ),
          serializable,
        );
        return c.json({ entry });
      },
    )

    .get(
      "/events/:eventId/schedule/entries/:entryId/history",
      describeRoute({
        tags: [T],
        summary: "An entry's history",
        description:
          "Every write to the entry, newest first: who, when, the action and the fields it changed (before and after). Staff only: any other caller gets 403. Writes from before the history existed are not listed. The body is `{ history }`.",
        security: bearer,
        parameters: [eventIdParam, entryIdParam],
        responses: {
          200: envelope(
            "The entry's history",
            "history",
            z.array(scheduleEntryHistoryItemSchema),
          ),
          400: errors[400]("Invalid route parameters"),
          ...authErrors,
          404: errors[404]("Entry"),
        },
      }),
      requireUser(),
      validateParam(entryParams),
      async (c) => {
        const { eventId, entryId } = c.req.valid("param");
        const history = await getEntryHistoryFn(
          { eventId, entryId, principal: c.get("principal") },
          dependencies,
        );
        return c.json({ history });
      },
    )

    .post(
      "/events/:eventId/schedule/entries/:entryId/move",
      describeRoute({
        tags: [T],
        summary: "Move an entry (timeline drag)",
        description: `Changes date and times only; refused with 409 while the timeline is locked. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam, entryIdParam],
        responses: {
          200: envelope("The entry", "entry", scheduleEntryViewSchema),
          ...entryWriteErrors,
        },
      }),
      admin,
      validateParam(entryParams),
      validateJson(moveScheduleEntryBodySchema, "Невалидно преместване"),
      async (c) => {
        const { eventId, entryId } = c.req.valid("param");
        const entry = await unitOfWork.run(
          (scope) =>
            moveEntryFn(
              { eventId, entryId, actor: c.get("principal").subject, input: c.req.valid("json") },
              { ...scope, clock, participantDirectory },
            ),
          serializable,
        );
        return c.json({ entry });
      },
    )

    .post(
      "/events/:eventId/schedule/entries/:entryId/hidden",
      describeRoute({
        tags: [T],
        summary: "Hide or show an entry",
        description: `Showing a hidden entry makes it "ново". ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam, entryIdParam],
        responses: {
          200: envelope("The entry", "entry", scheduleEntryViewSchema),
          ...entryWriteErrors,
        },
      }),
      admin,
      validateParam(entryParams),
      validateJson(setScheduleEntryHiddenBodySchema, "Невалидна заявка"),
      async (c) => {
        const { eventId, entryId } = c.req.valid("param");
        const { hidden, expectedUpdatedAt } = c.req.valid("json");
        const entry = await unitOfWork.run(
          (scope) =>
            setEntryHiddenFn(
              { eventId, entryId, actor: c.get("principal").subject, hidden, expectedUpdatedAt },
              { ...scope, clock, participantDirectory },
            ),
          serializable,
        );
        return c.json({ entry });
      },
    )

    .post(
      "/events/:eventId/schedule/days/:date/hidden",
      describeRoute({
        tags: [T],
        summary: "Hide or show a whole day",
        description: `Applies to every live (non-withdrawn) entry of the date. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam, pathParam("date", "Date, YYYY-MM-DD.")],
        responses: {
          200: jsonResponse(
            "How many entries changed",
            z.object({ updated: z.number().int() }),
          ),
          400: errors[400](),
          ...authErrors,
          404: errors[404]("Event"),
        },
      }),
      admin,
      validateParam(dayParams),
      validateJson(setScheduleDayHiddenBodySchema, "Невалидна заявка"),
      async (c) => {
        const { eventId, date } = c.req.valid("param");
        const result = await unitOfWork.run(
          (scope) =>
            setDayHiddenFn(
              { eventId, date, actor: c.get("principal").subject, hidden: c.req.valid("json").hidden },
              { ...scope, clock, participantDirectory },
            ),
          serializable,
        );
        return c.json(result);
      },
    )

    .delete(
      "/events/:eventId/schedule/entries/:entryId",
      describeRoute({
        tags: [T],
        summary: "Withdraw an entry (\"отпада\")",
        description: `The entry stays, struck through, until its date has passed. Carries \`expectedUpdatedAt\` as a query parameter. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam, entryIdParam],
        responses: {
          200: envelope("The entry", "entry", scheduleEntryViewSchema),
          ...entryWriteErrors,
        },
      }),
      admin,
      validateParam(entryParams),
      validateQuery(scheduleEntryGuardQuerySchema),
      async (c) => {
        const { eventId, entryId } = c.req.valid("param");
        const { expectedUpdatedAt } = c.req.valid("query");
        const entry = await unitOfWork.run(
          (scope) =>
            withdrawEntryFn(
              { eventId, entryId, actor: c.get("principal").subject, expectedUpdatedAt },
              { ...scope, clock, participantDirectory },
            ),
          serializable,
        );
        return c.json({ entry });
      },
    )

    .post(
      "/events/:eventId/schedule/entries/:entryId/restore",
      describeRoute({
        tags: [T],
        summary: "Restore a withdrawn entry (\"върни\")",
        description: adminScope,
        security: bearer,
        parameters: [eventIdParam, entryIdParam],
        responses: {
          200: envelope("The entry", "entry", scheduleEntryViewSchema),
          ...entryWriteErrors,
        },
      }),
      admin,
      validateParam(entryParams),
      validateJson(restoreScheduleEntryBodySchema, "Невалидна заявка"),
      async (c) => {
        const { eventId, entryId } = c.req.valid("param");
        const { expectedUpdatedAt } = c.req.valid("json");
        const entry = await unitOfWork.run(
          (scope) =>
            restoreEntryFn(
              { eventId, entryId, actor: c.get("principal").subject, expectedUpdatedAt },
              { ...scope, clock, participantDirectory },
            ),
          serializable,
        );
        return c.json({ entry });
      },
    )

    .delete(
      "/events/:eventId/schedule/entries/:entryId/purge",
      describeRoute({
        tags: [T],
        summary: "Delete a withdrawn entry for good (\"махни окончателно\")",
        description: `Only a withdrawn entry can be purged. Carries \`expectedUpdatedAt\` as a query parameter. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam, entryIdParam],
        responses: {
          204: noContent,
          ...entryWriteErrors,
        },
      }),
      admin,
      validateParam(entryParams),
      validateQuery(scheduleEntryGuardQuerySchema),
      async (c) => {
        const { eventId, entryId } = c.req.valid("param");
        const { expectedUpdatedAt } = c.req.valid("query");
        await unitOfWork.run(
          (scope) =>
            purgeEntryFn(
              { eventId, entryId, expectedUpdatedAt },
              { ...scope, clock, participantDirectory },
            ),
          serializable,
        );
        return c.body(null, 204);
      },
    )

    .put(
      "/events/:eventId/schedule/entries/:entryId/owners",
      describeRoute({
        tags: [T],
        summary: "Replace an entry's Owners and their Tasks",
        description: `Not a visible change: the entry's marks do not move. Every Owner must be Staff. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam, entryIdParam],
        responses: {
          200: envelope("The entry", "entry", scheduleEntryViewSchema),
          ...entryWriteErrors,
          400: errors[400]("Invalid route parameters, or an Owner is not Staff"),
        },
      }),
      admin,
      validateParam(entryParams),
      validateJson(setScheduleEntryOwnersBodySchema, "Невалидни отговорници"),
      async (c) => {
        const { eventId, entryId } = c.req.valid("param");
        const entry = await unitOfWork.run(
          (scope) =>
            setEntryOwnersFn(
              { eventId, entryId, actor: c.get("principal").subject, input: c.req.valid("json") },
              { ...scope, clock, participantDirectory },
            ),
          serializable,
        );
        return c.json({ entry });
      },
    )

    // --- Locations -----------------------------------------------------------
    .get(
      "/events/:eventId/schedule/locations",
      describeRoute({
        tags: [T],
        summary: "List the Locations with their usage",
        description: "Staff only (any backoffice permission but only `scoring:jury`).",
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          200: envelope(
            "Locations",
            "locations",
            z.array(scheduleLocationUsageSchema),
          ),
          400: errors[400]("Invalid route parameters"),
          ...authErrors,
          404: errors[404]("Event"),
        },
      }),
      requireUser(),
      validateParam(eventParams),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const locations = await listLocationsFn(
          { eventId, principal: c.get("principal") },
          dependencies,
        );
        return c.json({ locations });
      },
    )

    .post(
      "/events/:eventId/schedule/locations",
      describeRoute({
        tags: [T],
        summary: "Create a Location",
        description: adminScope,
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          201: envelope("The Location", "location", scheduleLocationSchema),
          400: errors[400](),
          ...authErrors,
          404: errors[404]("Event"),
          409: errors[409]("A Location with this name exists"),
        },
      }),
      admin,
      validateParam(eventParams),
      validateJson(createScheduleLocationBodySchema, "Невалидно място"),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const location = await createLocationFn(
          { eventId, input: c.req.valid("json") },
          dependencies,
        );
        return c.json({ location }, 201);
      },
    )

    .patch(
      "/events/:eventId/schedule/locations/:locationId",
      describeRoute({
        tags: [T],
        summary: "Rename or reorder a Location",
        description: adminScope,
        security: bearer,
        parameters: [eventIdParam, locationIdParam],
        responses: {
          200: envelope("The Location", "location", scheduleLocationSchema),
          400: errors[400](),
          ...authErrors,
          404: errors[404]("Location"),
          409: errors[409]("A Location with this name exists"),
        },
      }),
      admin,
      validateParam(locationParams),
      validateJson(updateScheduleLocationBodySchema, "Невалидно място"),
      async (c) => {
        const { eventId, locationId } = c.req.valid("param");
        const location = await updateLocationFn(
          { eventId, locationId, input: c.req.valid("json") },
          dependencies,
        );
        return c.json({ location });
      },
    )

    .delete(
      "/events/:eventId/schedule/locations/:locationId",
      describeRoute({
        tags: [T],
        summary: "Delete a Location",
        description: `Refused with 409 while any entry uses it. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam, locationIdParam],
        responses: {
          204: noContent,
          400: errors[400]("Invalid route parameters"),
          ...authErrors,
          404: errors[404]("Location"),
          409: errors[409]("The Location is in use"),
        },
      }),
      admin,
      validateParam(locationParams),
      async (c) => {
        const { eventId, locationId } = c.req.valid("param");
        await unitOfWork.run(
          (scope) =>
            deleteLocationFn({ eventId, locationId }, { ...scope, clock, participantDirectory }),
          serializable,
        );
        return c.body(null, 204);
      },
    )

    // --- Copy from another event --------------------------------------------
    .get(
      "/events/:eventId/schedule/copy-source",
      describeRoute({
        tags: [T],
        summary: "What can be copied from another event",
        description: `The source event's live entries (withdrawn ones left out) with their Day labels, and its Locations. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          200: jsonResponse("The source's entries and Locations", scheduleCopySourceSchema),
          400: errors[400]("Invalid route parameters or query"),
          ...authErrors,
          404: errors[404]("Event"),
        },
      }),
      admin,
      validateParam(eventParams),
      validateQuery(scheduleCopySourceQuerySchema),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const { sourceEventId } = c.req.valid("query");
        const source = await getCopySourceFn(
          { eventId, sourceEventId },
          dependencies,
        );
        return c.json(source);
      },
    )

    .post(
      "/events/:eventId/schedule/copy",
      describeRoute({
        tags: [T],
        summary: "Copy entries and Locations from another event",
        description: `Only adds: copied entries arrive hidden, with no Owners or tasks, and dates move by the difference of the events' start dates. Locations are matched by name and added when missing. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          200: jsonResponse("How many entries and Locations were added", scheduleCopyResultSchema),
          400: errors[400]("Invalid body, the same event, or ids not from the source"),
          ...authErrors,
          404: errors[404]("Event"),
        },
      }),
      admin,
      validateParam(eventParams),
      validateJson(copyScheduleBodySchema, "Невалидно копиране"),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const result = await unitOfWork.run(
          (scope) =>
            copyScheduleFn(
              { eventId, actor: c.get("principal").subject, input: c.req.valid("json") },
              scope,
            ),
          serializable,
        );
        return c.json(result);
      },
    )

    // --- Excel export --------------------------------------------------------
    .get(
      "/events/:eventId/schedule/export.xlsx",
      describeRoute({
        tags: [T],
        summary: "Export the Schedule to Excel (.xlsx)",
        description:
          "One sheet, one row per entry by date and time, every cell a string; hidden and withdrawn entries are included. Staff only: any other caller, a juror included, gets 403.",
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          200: binaryResponse("The Schedule as an Excel workbook"),
          400: errors[400]("Invalid route parameters"),
          ...authErrors,
          404: errors[404]("Event"),
        },
      }),
      requireUser(),
      validateParam(eventParams),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const file = await exportScheduleFn(
          { eventId, principal: c.get("principal") },
          dependencies,
        );
        c.header(
          "Content-Type",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        );
        c.header("Content-Disposition", `attachment; filename="${file.filename}"`);
        return c.body(file.buffer as any, 200);
      },
    );
}
