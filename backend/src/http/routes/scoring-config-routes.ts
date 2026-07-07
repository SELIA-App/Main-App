import type { Context, Hono } from "hono";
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
  updateCriterionBodySchema,
  updatePhaseBodySchema,
  upsertEventScoringConfigBodySchema,
} from "../../core";
import {
  createAuthMiddleware,
  requireScopes,
} from "../middleware/auth-middleware";
import type { AppEnv } from "../types";

const invalid = (c: Context<AppEnv>, issues: unknown) =>
  c.json({ message: "Invalid request", issues }, 400);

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
  app.get("/judges", ...admin, async (c) => {
    const judges = await listJudgesFn({
      participantDirectory: dependencies.participantDirectory,
    });
    return c.json({ judges });
  });

  // --- Phases ---------------------------------------------------------------
  app.get("/events/:eventId/phases", ...admin, async (c) => {
    const phases = await listPhasesFn(
      { eventId: c.req.param("eventId") },
      { phaseRepository: dependencies.phaseRepository },
    );
    return c.json({ phases });
  });

  app.post("/events/:eventId/phases", ...admin, async (c) => {
    const parsed = createPhaseBodySchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return invalid(c, parsed.error.issues);
    const phase = await createPhaseFn(
      { ...parsed.data, eventId: c.req.param("eventId") },
      { phaseRepository: dependencies.phaseRepository },
    );
    return c.json({ phase }, 201);
  });

  app.patch("/phases/:id", ...admin, async (c) => {
    const parsed = updatePhaseBodySchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return invalid(c, parsed.error.issues);
    const phase = await updatePhaseFn(
      { id: c.req.param("id"), input: parsed.data },
      { phaseRepository: dependencies.phaseRepository },
    );
    if (!phase) return c.json({ message: "Phase not found" }, 404);
    return c.json({ phase });
  });

  app.delete("/phases/:id", ...admin, async (c) => {
    await deletePhaseFn(
      { id: c.req.param("id") },
      { phaseRepository: dependencies.phaseRepository },
    );
    return c.body(null, 204);
  });

  // --- Criteria -------------------------------------------------------------
  app.get("/events/:eventId/criteria", ...admin, async (c) => {
    const criteria = await listCriteriaFn(
      {
        eventId: c.req.param("eventId"),
        categoryId: c.req.query("categoryId") || undefined,
      },
      { criterionRepository: dependencies.criterionRepository },
    );
    return c.json({ criteria });
  });

  app.post("/events/:eventId/criteria", ...admin, async (c) => {
    const parsed = createCriterionBodySchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return invalid(c, parsed.error.issues);
    const criterion = await createCriterionFn(
      { ...parsed.data, eventId: c.req.param("eventId") },
      { criterionRepository: dependencies.criterionRepository },
    );
    return c.json({ criterion }, 201);
  });

  app.patch("/criteria/:id", ...admin, async (c) => {
    const parsed = updateCriterionBodySchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return invalid(c, parsed.error.issues);
    const criterion = await updateCriterionFn(
      { id: c.req.param("id"), input: parsed.data },
      { criterionRepository: dependencies.criterionRepository },
    );
    if (!criterion) return c.json({ message: "Criterion not found" }, 404);
    return c.json({ criterion });
  });

  app.delete("/criteria/:id", ...admin, async (c) => {
    await deleteCriterionFn(
      { id: c.req.param("id") },
      { criterionRepository: dependencies.criterionRepository },
    );
    return c.body(null, 204);
  });

  // --- Scoring config (per scope) ------------------------------------------
  app.get("/events/:eventId/scoring-config", ...admin, async (c) => {
    const configs = await listScoringConfigsFn(
      { eventId: c.req.param("eventId") },
      { eventScoringConfigRepository: dependencies.eventScoringConfigRepository },
    );
    return c.json({ configs });
  });

  app.put("/events/:eventId/scoring-config", ...admin, async (c) => {
    const parsed = upsertEventScoringConfigBodySchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return invalid(c, parsed.error.issues);
    const config = await upsertScoringConfigFn(
      { ...parsed.data, eventId: c.req.param("eventId") },
      { eventScoringConfigRepository: dependencies.eventScoringConfigRepository },
    );
    return c.json({ config });
  });

  // --- Jury assignments -----------------------------------------------------
  app.get("/events/:eventId/jury", ...admin, async (c) => {
    const assignments = await listJuryAssignmentsFn(
      { eventId: c.req.param("eventId") },
      { juryAssignmentRepository: dependencies.juryAssignmentRepository },
    );
    return c.json({ assignments });
  });

  app.post("/events/:eventId/jury", ...admin, async (c) => {
    const parsed = createJuryAssignmentBodySchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return invalid(c, parsed.error.issues);
    const assignment = await assignJuryFn(
      { ...parsed.data, eventId: c.req.param("eventId") },
      { juryAssignmentRepository: dependencies.juryAssignmentRepository },
    );
    return c.json({ assignment }, 201);
  });

  app.delete("/jury/:id", ...admin, async (c) => {
    await removeJuryAssignmentFn(
      { id: c.req.param("id") },
      { juryAssignmentRepository: dependencies.juryAssignmentRepository },
    );
    return c.body(null, 204);
  });

  // --- Copy config from a previous event -----------------------------------
  app.post(
    "/events/:eventId/scoring/copy-from/:sourceEventId",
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
    ...admin,
    async (c) => {
      const parsed = createParticipantGroupBodySchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) return invalid(c, parsed.error.issues);
      const group = await createParticipantGroupFn(
        {
          ...parsed.data,
          eventId: c.req.param("eventId"),
          categoryId: c.req.param("categoryId"),
        },
        { participantGroupRepository: dependencies.participantGroupRepository },
      );
      return c.json({ group }, 201);
    },
  );

  app.delete("/participant-groups/:id", ...admin, async (c) => {
    await deleteParticipantGroupFn(
      { id: c.req.param("id") },
      { participantGroupRepository: dependencies.participantGroupRepository },
    );
    return c.body(null, 204);
  });

  app.patch(
    "/registrations/:registrationId/participant-group",
    ...admin,
    async (c) => {
      const parsed = assignParticipantGroupBodySchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) return invalid(c, parsed.error.issues);
      const registration = await assignRegistrationToGroupFn(
        {
          registrationId: c.req.param("registrationId"),
          participantGroupId: parsed.data.participantGroupId,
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
