import type { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import {
  createCriterionFn,
  deleteCriterionFn,
  listCriteriaFn,
  updateCriterionFn,
} from "../../app/scoring/criteriaFns";
import {
  createPhaseFn,
  deletePhaseFn,
  listPhasesFn,
  updatePhaseFn,
} from "../../app/scoring/phaseFns";
import {
  listScoringConfigsFn,
  upsertScoringConfigFn,
} from "../../app/scoring/scoringConfigFns";
import {
  assignJuryFn,
  listJuryAssignmentsFn,
  removeJuryAssignmentFn,
} from "../../app/scoring/juryFns";
import { copyScoringConfigFn } from "../../app/scoring/copyScoringConfigFn";
import { listJudgesFn } from "../../app/scoring/listJudgesFn";
import {
  assignRegistrationToGroupFn,
  createParticipantGroupFn,
  deleteParticipantGroupFn,
  listParticipantGroupsFn,
} from "../../app/scoring/participantGroupFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  assignParticipantGroupBodySchema,
  createCriterionBodySchema,
  createJuryAssignmentBodySchema,
  createParticipantGroupBodySchema,
  createPhaseBodySchema,
  criterionSchema,
  eventScoringConfigSchema,
  juryAssignmentSchema,
  participantGroupSchema,
  phaseSchema,
  registrationSchema,
  updateCriterionBodySchema,
  updatePhaseBodySchema,
  upsertEventScoringConfigBodySchema,
} from "../../core";
import {
  createAuthMiddleware,
  requireScopes,
} from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  noContent,
  pathParam,
  queryParam,
  Tags,
  validateJson,
} from "../openapi/helpers";
import {
  copyScoringConfigResultSchema,
  participantProfileSchema,
} from "../openapi/schemas";
import type { AppEnv } from "../types";

/** Everything here is admin-only under `manage:events`. */
const adminScope = "Requires scope `manage:events`.";
const T = Tags.scoringConfig;
/** Common auth error responses for the admin routes here. */
const authErrors = { 401: errors[401](), 403: errors[403]() };

/**
 * Scoring configuration admin — phases, criteria, per-scope config, jury
 * assignment, and the copy-from-previous-event helper. All under `manage:events`
 * (organizers configure an event's scoring alongside the event itself).
 */
export function registerScoringConfigRoutes(
  app: Hono<AppEnv>,
  dependencies: ServerDependencies,
): void {
  const authenticate = createAuthMiddleware({
    tokenVerifier: dependencies.tokenVerifier,
    loggerService: dependencies.loggerService,
  });
  const admin = [authenticate, requireScopes("manage:events")] as const;

  // --- Judge directory ------------------------------------------------------
  // Users eligible to be assigned as jury (Logto role grants manage:scores).
  app.get(
    "/judges",
    describeRoute({
      tags: [T],
      summary: "List assignable judges",
      description: `Users whose Logto role grants \`manage:scores\`. ${adminScope}`,
      security: bearer,
      responses: {
        200: envelope("Judges", "judges", z.array(participantProfileSchema)),
        ...authErrors,
      },
    }),
    ...admin,
    async (c) => {
      const judges = await listJudgesFn({
        participantDirectory: dependencies.participantDirectory,
      });
      return c.json({ judges });
    },
  );

  // --- Phases ---------------------------------------------------------------
  app.get(
    "/events/:eventId/phases",
    describeRoute({
      tags: [T],
      summary: "List an event's phases",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        200: envelope("Phases", "phases", z.array(phaseSchema)),
        ...authErrors,
      },
    }),
    ...admin,
    async (c) => {
      const phases = await listPhasesFn(
        { eventId: c.req.param("eventId") },
        { phaseRepository: dependencies.phaseRepository },
      );
      return c.json({ phases });
    },
  );

  app.post(
    "/events/:eventId/phases",
    describeRoute({
      tags: [T],
      summary: "Create a phase",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        201: envelope("Created phase", "phase", phaseSchema),
        400: errors[400](),
        ...authErrors,
      },
    }),
    ...admin,
    validateJson(createPhaseBodySchema, "Invalid request"),
    async (c) => {
      const phase = await createPhaseFn(
        { ...c.req.valid("json"), eventId: c.req.param("eventId") },
        { phaseRepository: dependencies.phaseRepository },
      );
      return c.json({ phase }, 201);
    },
  );

  app.patch(
    "/phases/:id",
    describeRoute({
      tags: [T],
      summary: "Update a phase",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("id", "Phase id.")],
      responses: {
        200: envelope("Updated phase", "phase", phaseSchema),
        400: errors[400](),
        ...authErrors,
        404: errors[404]("Phase"),
      },
    }),
    ...admin,
    validateJson(updatePhaseBodySchema, "Invalid request"),
    async (c) => {
      const phase = await updatePhaseFn(
        { id: c.req.param("id"), input: c.req.valid("json") },
        { phaseRepository: dependencies.phaseRepository },
      );
      if (!phase) return c.json({ message: "Phase not found" }, 404);
      return c.json({ phase });
    },
  );

  app.delete(
    "/phases/:id",
    describeRoute({
      tags: [T],
      summary: "Delete a phase",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("id", "Phase id.")],
      responses: { 204: noContent, ...authErrors },
    }),
    ...admin,
    async (c) => {
      await deletePhaseFn(
        { id: c.req.param("id") },
        { phaseRepository: dependencies.phaseRepository },
      );
      return c.body(null, 204);
    },
  );

  // --- Criteria -------------------------------------------------------------
  app.get(
    "/events/:eventId/criteria",
    describeRoute({
      tags: [T],
      summary: "List an event's criteria",
      description: adminScope,
      security: bearer,
      parameters: [
        pathParam("eventId", "Event id."),
        queryParam("categoryId", "Filter to a single category."),
      ],
      responses: {
        200: envelope("Criteria", "criteria", z.array(criterionSchema)),
        ...authErrors,
      },
    }),
    ...admin,
    async (c) => {
      const criteria = await listCriteriaFn(
        {
          eventId: c.req.param("eventId"),
          categoryId: c.req.query("categoryId") || undefined,
        },
        { criterionRepository: dependencies.criterionRepository },
      );
      return c.json({ criteria });
    },
  );

  app.post(
    "/events/:eventId/criteria",
    describeRoute({
      tags: [T],
      summary: "Create a criterion",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        201: envelope("Created criterion", "criterion", criterionSchema),
        400: errors[400](),
        ...authErrors,
      },
    }),
    ...admin,
    validateJson(createCriterionBodySchema, "Invalid request"),
    async (c) => {
      const criterion = await createCriterionFn(
        { ...c.req.valid("json"), eventId: c.req.param("eventId") },
        { criterionRepository: dependencies.criterionRepository },
      );
      return c.json({ criterion }, 201);
    },
  );

  app.patch(
    "/criteria/:id",
    describeRoute({
      tags: [T],
      summary: "Update a criterion",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("id", "Criterion id.")],
      responses: {
        200: envelope("Updated criterion", "criterion", criterionSchema),
        400: errors[400](),
        ...authErrors,
        404: errors[404]("Criterion"),
      },
    }),
    ...admin,
    validateJson(updateCriterionBodySchema, "Invalid request"),
    async (c) => {
      const criterion = await updateCriterionFn(
        { id: c.req.param("id"), input: c.req.valid("json") },
        { criterionRepository: dependencies.criterionRepository },
      );
      if (!criterion) return c.json({ message: "Criterion not found" }, 404);
      return c.json({ criterion });
    },
  );

  app.delete(
    "/criteria/:id",
    describeRoute({
      tags: [T],
      summary: "Delete a criterion",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("id", "Criterion id.")],
      responses: { 204: noContent, ...authErrors },
    }),
    ...admin,
    async (c) => {
      await deleteCriterionFn(
        { id: c.req.param("id") },
        { criterionRepository: dependencies.criterionRepository },
      );
      return c.body(null, 204);
    },
  );

  // --- Scoring config (per scope) ------------------------------------------
  app.get(
    "/events/:eventId/scoring-config",
    describeRoute({
      tags: [T],
      summary: "List per-scope scoring config",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        200: envelope("Configs", "configs", z.array(eventScoringConfigSchema)),
        ...authErrors,
      },
    }),
    ...admin,
    async (c) => {
      const configs = await listScoringConfigsFn(
        { eventId: c.req.param("eventId") },
        {
          eventScoringConfigRepository:
            dependencies.eventScoringConfigRepository,
        },
      );
      return c.json({ configs });
    },
  );

  app.put(
    "/events/:eventId/scoring-config",
    describeRoute({
      tags: [T],
      summary: "Upsert scoring config for a scope",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        200: envelope("Saved config", "config", eventScoringConfigSchema),
        400: errors[400](),
        ...authErrors,
      },
    }),
    ...admin,
    validateJson(upsertEventScoringConfigBodySchema, "Invalid request"),
    async (c) => {
      const config = await upsertScoringConfigFn(
        { ...c.req.valid("json"), eventId: c.req.param("eventId") },
        {
          eventScoringConfigRepository:
            dependencies.eventScoringConfigRepository,
        },
      );
      return c.json({ config });
    },
  );

  // --- Jury assignments -----------------------------------------------------
  app.get(
    "/events/:eventId/jury",
    describeRoute({
      tags: [T],
      summary: "List jury assignments",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        200: envelope(
          "Assignments",
          "assignments",
          z.array(juryAssignmentSchema),
        ),
        ...authErrors,
      },
    }),
    ...admin,
    async (c) => {
      const assignments = await listJuryAssignmentsFn(
        { eventId: c.req.param("eventId") },
        { juryAssignmentRepository: dependencies.juryAssignmentRepository },
      );
      return c.json({ assignments });
    },
  );

  app.post(
    "/events/:eventId/jury",
    describeRoute({
      tags: [T],
      summary: "Assign a jury member to a scope",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        201: envelope("Assignment", "assignment", juryAssignmentSchema),
        400: errors[400](),
        ...authErrors,
      },
    }),
    ...admin,
    validateJson(createJuryAssignmentBodySchema, "Invalid request"),
    async (c) => {
      const assignment = await assignJuryFn(
        { ...c.req.valid("json"), eventId: c.req.param("eventId") },
        { juryAssignmentRepository: dependencies.juryAssignmentRepository },
      );
      return c.json({ assignment }, 201);
    },
  );

  app.delete(
    "/jury/:id",
    describeRoute({
      tags: [T],
      summary: "Remove a jury assignment",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("id", "Jury assignment id.")],
      responses: { 204: noContent, ...authErrors },
    }),
    ...admin,
    async (c) => {
      await removeJuryAssignmentFn(
        { id: c.req.param("id") },
        { juryAssignmentRepository: dependencies.juryAssignmentRepository },
      );
      return c.body(null, 204);
    },
  );

  // --- Copy config from a previous event -----------------------------------
  app.post(
    "/events/:eventId/scoring/copy-from/:sourceEventId",
    describeRoute({
      tags: [T],
      summary: "Copy scoring config from another event",
      description: `Clones phases, criteria, and per-scope config onto this event. ${adminScope}`,
      security: bearer,
      parameters: [
        pathParam("eventId", "Target event id."),
        pathParam("sourceEventId", "Source event id to copy from."),
      ],
      responses: {
        200: envelope("Copy summary", "copied", copyScoringConfigResultSchema),
        ...authErrors,
      },
    }),
    ...admin,
    async (c) => {
      const result = await copyScoringConfigFn(
        {
          sourceEventId: c.req.param("sourceEventId"),
          targetEventId: c.req.param("eventId"),
        },
        {
          phaseRepository: dependencies.phaseRepository,
          criterionRepository: dependencies.criterionRepository,
          eventScoringConfigRepository:
            dependencies.eventScoringConfigRepository,
        },
      );
      return c.json({ copied: result });
    },
  );

  // --- Participant groups (teams) ------------------------------------------
  app.get(
    "/events/:eventId/categories/:categoryId/participant-groups",
    describeRoute({
      tags: [T],
      summary: "List participant groups (teams)",
      description: adminScope,
      security: bearer,
      parameters: [
        pathParam("eventId", "Event id."),
        pathParam("categoryId", "Category id."),
      ],
      responses: {
        200: envelope("Groups", "groups", z.array(participantGroupSchema)),
        ...authErrors,
      },
    }),
    ...admin,
    async (c) => {
      const groups = await listParticipantGroupsFn(
        {
          eventId: c.req.param("eventId"),
          categoryId: c.req.param("categoryId"),
        },
        { participantGroupRepository: dependencies.participantGroupRepository },
      );
      return c.json({ groups });
    },
  );

  app.post(
    "/events/:eventId/categories/:categoryId/participant-groups",
    describeRoute({
      tags: [T],
      summary: "Create a participant group",
      description: adminScope,
      security: bearer,
      parameters: [
        pathParam("eventId", "Event id."),
        pathParam("categoryId", "Category id."),
      ],
      responses: {
        201: envelope("Created group", "group", participantGroupSchema),
        400: errors[400](),
        ...authErrors,
      },
    }),
    ...admin,
    validateJson(createParticipantGroupBodySchema, "Invalid request"),
    async (c) => {
      const group = await createParticipantGroupFn(
        {
          ...c.req.valid("json"),
          eventId: c.req.param("eventId"),
          categoryId: c.req.param("categoryId"),
        },
        { participantGroupRepository: dependencies.participantGroupRepository },
      );
      return c.json({ group }, 201);
    },
  );

  app.delete(
    "/participant-groups/:id",
    describeRoute({
      tags: [T],
      summary: "Delete a participant group",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("id", "Participant group id.")],
      responses: { 204: noContent, ...authErrors },
    }),
    ...admin,
    async (c) => {
      await deleteParticipantGroupFn(
        { id: c.req.param("id") },
        { participantGroupRepository: dependencies.participantGroupRepository },
      );
      return c.body(null, 204);
    },
  );

  app.patch(
    "/registrations/:registrationId/participant-group",
    describeRoute({
      tags: [T],
      summary: "Set a registration's group membership",
      description: `Assign (or clear with null) a registration's team. ${adminScope}`,
      security: bearer,
      parameters: [pathParam("registrationId", "Registration id.")],
      responses: {
        200: envelope(
          "Updated registration",
          "registration",
          registrationSchema,
        ),
        400: errors[400](),
        ...authErrors,
        404: errors[404]("Registration"),
      },
    }),
    ...admin,
    validateJson(assignParticipantGroupBodySchema, "Invalid request"),
    async (c) => {
      const registration = await assignRegistrationToGroupFn(
        {
          registrationId: c.req.param("registrationId"),
          participantGroupId: c.req.valid("json").participantGroupId,
        },
        { registrationRepository: dependencies.registrationRepository },
      );
      if (!registration) {
        return c.json({ message: "Registration not found" }, 404);
      }
      return c.json({ registration });
    },
  );
}
