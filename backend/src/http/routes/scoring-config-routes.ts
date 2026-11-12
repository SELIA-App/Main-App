import { Hono } from "hono";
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
  setCurrentPhaseFn,
  updatePhaseFn,
} from "../../app/scoring/phaseFns";
import {
  listScoringConfigsFn,
  upsertScoringConfigFn,
} from "../../app/scoring/scoringConfigFns";
import {
  assignJuryFn,
  listAssignedJurorsFn,
  listJuryAssignmentsFn,
  removeJuryAssignmentFn,
} from "../../app/scoring/juryFns";
import { copyScoringConfigFn } from "../../app/scoring/copyScoringConfigFn";
import { setEventCategoryCriteriaFn } from "../../app/scoring/syncCriteria";
import { createJurorAccountFn, listJudgesFn } from "../../app/scoring/listJudgesFn";
import { importJurorsFn, previewJurorImportFn } from "../../app/scoring/jurorImportFns";
import {
  assignRegistrationToGroupFn,
  createParticipantGroupFn,
  deleteParticipantGroupFn,
  listParticipantGroupsFn,
} from "../../app/scoring/participantGroupFns";
import { setCategoryGroupingFn } from "../../app/scoring/categoryGroupingFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  assignParticipantGroupBodySchema,
  categorySchema,
  type Principal,
  principalHasScopes,
  setCategoryGroupingBodySchema,
  createCriterionBodySchema,
  assignJuryBodySchema,
  importJurorsBodySchema,
  jurorImportPreviewRowSchema,
  jurorImportResultSchema,
  previewJurorImportBodySchema,
  createSignInAccountBodySchema,
  createParticipantGroupBodySchema,
  createPhaseBodySchema,
  criteriaSchema,
  criterionSchema,
  eventScoringConfigSchema,
  juryAssignmentSchema,
  participantGroupSchema,
  eventSchema,
  phaseSchema,
  setCurrentPhaseBodySchema,
  signInCredentialsSchema,
  registrationResponseSchema,
  toRegistrationResponse,
  setCategoryCriteriaBodySchema,
  updateCriterionBodySchema,
  updatePhaseBodySchema,
  upsertEventScoringConfigBodySchema,
} from "../../core";
import { requireAnyScope, requireScopes } from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  jsonResponse,
  noContent,
  pathParam,
  queryParam,
  Tags,
  validateJson,
} from "../openapi/helpers";
import {
  assignedJurorSchema,
  copyScoringConfigResultSchema,
  participantGroupWithMembersSchema,
  participantProfileSchema,
} from "../openapi/schemas";
import type { AppEnv } from "../types";

/** Who changes groups now: after a category's deadline only `scoring:admin`. */
const editorOf = (principal: Principal) => ({
  isAdmin: principalHasScopes(principal, ["scoring:admin"]),
  now: new Date(),
});

/** Everything here is `scoring:admin`, except participant groups. */
const adminScope = "Requires `scoring:admin`.";
const groupsScope = "Requires `scoring:admin` or `scoring:coordinator`.";
const T = Tags.scoringConfig;
/** Common auth error responses for the admin routes here. */
const authErrors = { 401: errors[401](), 403: errors[403]() };

/**
 * Scoring configuration admin — phases, criteria, per-scope config, jury
 * assignment, the copy-from-previous-event helper (all `scoring:admin`) and
 * participant groups (`scoring:admin` or `scoring:coordinator`).
 */
export function scoringConfigRoutes(dependencies: ServerDependencies) {
  const admin = requireScopes("scoring:admin");
  const groups = requireAnyScope("scoring:admin", "scoring:coordinator");

  // --- Judge directory ------------------------------------------------------
  // Users eligible to be assigned as jury (Logto role grants scoring:jury).
  return (
    new Hono<AppEnv>()
      .get(
        "/judges",
        describeRoute({
          tags: [T],
          summary: "List assignable judges",
          description: `Users whose Logto role grants \`scoring:jury\`. ${adminScope}`,
          security: bearer,
          responses: {
            200: envelope(
              "Judges",
              "judges",
              z.array(participantProfileSchema),
            ),
            ...authErrors,
          },
        }),
        admin,
        async (c) => {
          const judges = await listJudgesFn({
            participantDirectory: dependencies.participantDirectory,
          });
          return c.json({ judges });
        },
      )

      .post(
        "/judges",
        describeRoute({
          tags: [T],
          summary: "Make an account for a new juror",
          description: `For a juror with no account yet: makes a Logto account (given and family name, e-mail, phone) with a generated 12-character password and gives it the juror's role (the one whose only permission is \`scoring:jury\`), so it is assignable at once. Returns the credentials once; the password is kept nowhere. 409 when the e-mail or the phone already has an account (listed in \`issues.accounts\`, two when they belong to different people), or when no such role exists. ${adminScope}`,
          security: bearer,
          responses: {
            201: envelope("The credentials to hand over", "credentials", signInCredentialsSchema),
            400: errors[400]("Invalid body, e-mail or phone"),
            ...authErrors,
            409: errors[409]("The e-mail or the phone already has an account, or there is no juror role"),
          },
        }),
        admin,
        validateJson(createSignInAccountBodySchema, "Невалиден профил"),
        async (c) => {
          const credentials = await createJurorAccountFn(c.req.valid("json"), {
            participantDirectory: dependencies.participantDirectory,
          });
          return c.json({ credentials }, 201);
        },
      )

      .post(
        "/judges/import/preview",
        describeRoute({
          tags: [T],
          summary: "Preview adding many jurors from a CSV",
          description: `Changes nothing. For every row (given and family name, e-mail, phone, as typed) says whether it would make a new account (all four needed), use the existing account its e-mail or phone belongs to (\`isJuror\`: whether it already holds the juror's role), or be skipped with a message (invalid e-mail or phone, the two belonging to different accounts, a repeat of an earlier row, missing fields for a new account). 409 when there is no role whose only permission is \`scoring:jury\`. Not recorded in the history. ${adminScope}`,
          security: bearer,
          responses: {
            200: envelope("One verdict per row, in order", "rows", z.array(jurorImportPreviewRowSchema)),
            400: errors[400]("Invalid body"),
            ...authErrors,
            409: errors[409]("There is no juror role"),
          },
        }),
        admin,
        validateJson(previewJurorImportBodySchema, "Невалиден файл"),
        async (c) => {
          const rows = await previewJurorImportFn(c.req.valid("json"), {
            participantDirectory: dependencies.participantDirectory,
          });
          return c.json({ rows });
        },
      )

      .post(
        "/judges/import",
        describeRoute({
          tags: [T],
          summary: "Add many jurors at once",
          description: `The rows a preview let through: \`create\` makes Logto accounts with generated 12-character passwords, \`existing\` names accounts by id. Every account gets the juror's role (the one whose only permission is \`scoring:jury\`) if it lacks it. Each row stands alone: one that fails is listed in \`failed\` and the rest go on. The passwords of \`created\` are returned once and kept nowhere. 409 when there is no juror role (nothing is done). The history keeps only the new accounts' names and the existing ids. ${adminScope}`,
          security: bearer,
          responses: {
            201: envelope("What was done", "result", jurorImportResultSchema),
            400: errors[400]("Invalid body"),
            ...authErrors,
            409: errors[409]("There is no juror role"),
          },
        }),
        admin,
        validateJson(importJurorsBodySchema, "Невалидни данни"),
        async (c) => {
          const result = await importJurorsFn(c.req.valid("json"), {
            participantDirectory: dependencies.participantDirectory,
            loggerService: dependencies.loggerService,
          });
          return c.json({ result }, 201);
        },
      )

      // --- Phases ---------------------------------------------------------------
      .get(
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
        admin,
        async (c) => {
          const phases = await listPhasesFn(
            { eventId: c.req.param("eventId") },
            { phaseRepository: dependencies.phaseRepository },
          );
          return c.json({ phases });
        },
      )

      .post(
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
        admin,
        validateJson(createPhaseBodySchema, "Невалидна заявка"),
        async (c) => {
          const phase = await createPhaseFn(
            { ...c.req.valid("json"), eventId: c.req.param("eventId") },
            { phaseRepository: dependencies.phaseRepository },
          );
          return c.json({ phase }, 201);
        },
      )

      .patch(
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
        admin,
        validateJson(updatePhaseBodySchema, "Невалидна заявка"),
        async (c) => {
          const phase = await updatePhaseFn(
            { id: c.req.param("id"), input: c.req.valid("json") },
            { phaseRepository: dependencies.phaseRepository },
          );
          if (!phase) return c.json({ message: "Фазата не е намерена" }, 404);
          return c.json({ phase });
        },
      )

      .delete(
        "/phases/:id",
        describeRoute({
          tags: [T],
          summary: "Delete a phase",
          description: adminScope,
          security: bearer,
          parameters: [pathParam("id", "Phase id.")],
          responses: {
            204: noContent,
            ...authErrors,
            409: errors[409]("Фазата съдържа въведени оценки"),
          },
        }),
        admin,
        async (c) => {
          await deletePhaseFn(
            { id: c.req.param("id") },
            {
              phaseRepository: dependencies.phaseRepository,
              criterionRepository: dependencies.criterionRepository,
              scoreRepository: dependencies.scoreRepository,
            },
          );
          return c.body(null, 204);
        },
      )

      .put(
        "/events/:eventId/current-phase",
        describeRoute({
          tags: [T],
          summary: "Set the event's current scoring phase",
          description: `\`phaseId: null\` clears it ("no phase"). The phase must belong to the event. ${adminScope}`,
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope("The event", "event", eventSchema),
            400: errors[400](),
            ...authErrors,
            404: errors[404]("Event"),
          },
        }),
        admin,
        validateJson(setCurrentPhaseBodySchema, "Невалидна заявка"),
        async (c) => {
          const event = await setCurrentPhaseFn(
            {
              eventId: c.req.param("eventId"),
              phaseId: c.req.valid("json").phaseId,
            },
            {
              eventRepository: dependencies.eventRepository,
              phaseRepository: dependencies.phaseRepository,
            },
          );
          if (!event) {
            return c.json({ message: "Състезанието не е намерено" }, 404);
          }
          return c.json({ event });
        },
      )

      // --- Criteria -------------------------------------------------------------
      .get(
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
        admin,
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
      )

      .post(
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
            409: errors[409]("Вече има критерий с това име в тази категория и възрастова група"),
          },
        }),
        admin,
        validateJson(createCriterionBodySchema, "Невалидна заявка"),
        async (c) => {
          const criterion = await createCriterionFn(
            { ...c.req.valid("json"), eventId: c.req.param("eventId") },
            {
              criterionRepository: dependencies.criterionRepository,
              categoryRepository: dependencies.categoryRepository,
            },
          );
          return c.json({ criterion }, 201);
        },
      )

      .patch(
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
            409: errors[409]("Критерият има въведени оценки или името му е заето"),
          },
        }),
        admin,
        validateJson(updateCriterionBodySchema, "Невалидна заявка"),
        async (c) => {
          const criterion = await updateCriterionFn(
            { id: c.req.param("id"), input: c.req.valid("json") },
            {
              criterionRepository: dependencies.criterionRepository,
              categoryRepository: dependencies.categoryRepository,
              scoreRepository: dependencies.scoreRepository,
            },
          );
          if (!criterion)
            return c.json({ message: "Критерият не е намерен" }, 404);
          return c.json({ criterion });
        },
      )

      .delete(
        "/criteria/:id",
        describeRoute({
          tags: [T],
          summary: "Delete a criterion",
          description: adminScope,
          security: bearer,
          parameters: [pathParam("id", "Criterion id.")],
          responses: {
            204: noContent,
            ...authErrors,
            409: errors[409]("Критерият има въведени оценки"),
          },
        }),
        admin,
        async (c) => {
          await deleteCriterionFn(
            { id: c.req.param("id") },
            {
              criterionRepository: dependencies.criterionRepository,
              scoreRepository: dependencies.scoreRepository,
            },
          );
          return c.body(null, 204);
        },
      )

      .put(
        "/events/:eventId/categories/:categoryId/criteria",
        describeRoute({
          tags: [T],
          summary: "Replace a category's criteria",
          description: `Sets the category's criteria in the given order. Each criterion may be tied to one of the event's phases (phaseId; null: every phase). Criteria are kept by label + phase, so their scores survive a reorder; a name repeated in the category (any phase, ignoring case and spaces) is a 409, a phase from another event a 400; changing the points of, or removing, a scored criterion is rejected. ${adminScope}`,
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("categoryId", "Category id (owned by the event)."),
          ],
          responses: {
            200: envelope("Saved criteria", "criteria", criteriaSchema),
            400: errors[400](),
            ...authErrors,
            404: errors[404]("Category"),
            409: errors[409]("Критерият има въведени оценки или името му е заето"),
          },
        }),
        admin,
        validateJson(setCategoryCriteriaBodySchema, "Невалидни критерии"),
        async (c) => {
          const criteria = await dependencies.unitOfWork.run((scope) =>
            setEventCategoryCriteriaFn(
              {
                eventId: c.req.param("eventId"),
                categoryId: c.req.param("categoryId"),
                criteria: c.req.valid("json").criteria,
              },
              scope,
            ),
          );
          return c.json({ criteria });
        },
      )

      // --- Scoring config (per scope) ------------------------------------------
      .get(
        "/events/:eventId/scoring-config",
        describeRoute({
          tags: [T],
          summary: "List per-scope scoring config",
          description: adminScope,
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope(
              "Configs",
              "configs",
              z.array(eventScoringConfigSchema),
            ),
            ...authErrors,
          },
        }),
        admin,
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
      )

      .put(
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
        admin,
        validateJson(upsertEventScoringConfigBodySchema, "Невалидна заявка"),
        async (c) => {
          const config = await upsertScoringConfigFn(
            { ...c.req.valid("json"), eventId: c.req.param("eventId") },
            {
              eventScoringConfigRepository:
                dependencies.eventScoringConfigRepository,
              categoryRepository: dependencies.categoryRepository,
            },
          );
          return c.json({ config });
        },
      )

      // --- Jury assignments -----------------------------------------------------
      .get(
        "/events/:eventId/jury",
        describeRoute({
          tags: [T],
          summary: "List jury assignments",
          description: `The event's assignments, and \`jurors\`: everyone they name, with the name from the directory and \`isJuror\` — whether their role still grants \`scoring:jury\` (without it they cannot score). ${adminScope}`,
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: jsonResponse(
              "Assignments",
              z.object({
                assignments: z.array(juryAssignmentSchema),
                jurors: z.array(assignedJurorSchema),
              }),
            ),
            ...authErrors,
          },
        }),
        admin,
        async (c) => {
          const assignments = await listJuryAssignmentsFn(
            { eventId: c.req.param("eventId") },
            { juryAssignmentRepository: dependencies.juryAssignmentRepository },
          );
          const jurors = await listAssignedJurorsFn(assignments, {
            participantDirectory: dependencies.participantDirectory,
          });
          return c.json({ assignments, jurors });
        },
      )

      .post(
        "/events/:eventId/jury/assignments",
        describeRoute({
          tags: [T],
          summary: "Assign jury members to scopes",
          description: `One or many assignments in one transaction (all or none). An assignment that already exists is not made twice; the response lists every requested one, in order. ${adminScope}`,
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            201: envelope("Assignments", "assignments", z.array(juryAssignmentSchema)),
            400: errors[400](),
            ...authErrors,
          },
        }),
        admin,
        validateJson(assignJuryBodySchema, "Невалидна заявка"),
        async (c) => {
          const { assignments } = c.req.valid("json");
          const eventId = c.req.param("eventId");
          const result = await dependencies.unitOfWork.run((scope) =>
            assignJuryFn({ eventId, assignments }, scope),
          );
          return c.json({ assignments: result }, 201);
        },
      )

      .delete(
        "/jury/:id",
        describeRoute({
          tags: [T],
          summary: "Remove a jury assignment",
          description: adminScope,
          security: bearer,
          parameters: [pathParam("id", "Jury assignment id.")],
          responses: { 204: noContent, ...authErrors },
        }),
        admin,
        async (c) => {
          await removeJuryAssignmentFn(
            { id: c.req.param("id") },
            { juryAssignmentRepository: dependencies.juryAssignmentRepository },
          );
          return c.body(null, 204);
        },
      )

      // --- Copy config from a previous event -----------------------------------
      .post(
        "/events/:eventId/scoring/copy-from/:sourceEventId",
        describeRoute({
          tags: [T],
          summary: "Copy scoring config from another event",
          description: `Copies phases, criteria and per-scope config onto this event, matching categories by slug or name. Allowed only while the event has no scores. ${adminScope}`,
          security: bearer,
          parameters: [
            pathParam("eventId", "Target event id."),
            pathParam("sourceEventId", "Source event id to copy from."),
          ],
          responses: {
            200: envelope(
              "Copy summary",
              "copied",
              copyScoringConfigResultSchema,
            ),
            ...authErrors,
            409: errors[409]("В събитието вече има оценки или името на критерий се повтаря"),
          },
        }),
        admin,
        async (c) => {
          // Clones phases, criteria and per-scope config in one transaction so a
          // failure can't leave the target event with a partial scoring setup.
          const result = await dependencies.unitOfWork.run((scope) =>
            copyScoringConfigFn(
              {
                sourceEventId: c.req.param("sourceEventId"),
                targetEventId: c.req.param("eventId"),
              },
              scope,
            ),
          );
          return c.json({ copied: result });
        },
      )

      // --- Group categories ------------------------------------------------------
      .put(
        "/events/:eventId/categories/:categoryId/grouping",
        describeRoute({
          tags: [T],
          summary: "Make a category individual or group",
          description:
            "Sets whether the category is scored by Participant group (ADR 0013), the " +
            "most members a group may have and until when groups can be formed and " +
            "changed. The kind cannot change once anything in the category is turned " +
            "in, and a group category takes no subcategory criteria or settings (409). " +
            adminScope,
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("categoryId", "Category id."),
          ],
          responses: {
            200: envelope("Updated category", "category", categorySchema),
            400: errors[400](),
            ...authErrors,
            404: errors[404]("Category"),
            409: errors[409](
              "Something is turned in, or the category has subcategory criteria or settings",
            ),
          },
        }),
        admin,
        validateJson(setCategoryGroupingBodySchema, "Невалидни настройки за групите"),
        async (c) => {
          const category = await setCategoryGroupingFn(
            {
              eventId: c.req.param("eventId"),
              categoryId: c.req.param("categoryId"),
              body: c.req.valid("json"),
            },
            dependencies,
          );
          return c.json({ category });
        },
      )

      // --- Participant groups (teams) ------------------------------------------
      .get(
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
            200: envelope(
              "Groups",
              "groups",
              z.array(participantGroupWithMembersSchema),
            ),
            ...authErrors,
          },
        }),
        groups,
        async (c) => {
          const groups = await listParticipantGroupsFn(
            {
              eventId: c.req.param("eventId"),
              categoryId: c.req.param("categoryId"),
            },
            {
              participantGroupRepository:
                dependencies.participantGroupRepository,
              registrationRepository: dependencies.registrationRepository,
            },
          );
          return c.json({ groups });
        },
      )

      .post(
        "/events/:eventId/categories/:categoryId/participant-groups",
        describeRoute({
          tags: [T],
          summary: "Create a participant group",
          description: `After the category's group-forming deadline only \`scoring:admin\` (403). ${groupsScope}`,
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("categoryId", "Category id."),
          ],
          responses: {
            201: envelope("Created group", "group", participantGroupSchema),
            400: errors[400](),
            ...authErrors,
            403: errors[403]("The group-forming deadline has passed"),
          },
        }),
        groups,
        validateJson(createParticipantGroupBodySchema, "Невалидна заявка"),
        async (c) => {
          const group = await createParticipantGroupFn(
            {
              ...c.req.valid("json"),
              eventId: c.req.param("eventId"),
              categoryId: c.req.param("categoryId"),
            },
            editorOf(c.get("principal")),
            {
              participantGroupRepository:
                dependencies.participantGroupRepository,
              categoryRepository: dependencies.categoryRepository,
            },
          );
          return c.json({ group }, 201);
        },
      )

      .delete(
        "/participant-groups/:id",
        describeRoute({
          tags: [T],
          summary: "Delete a participant group",
          description: `After the category's group-forming deadline only \`scoring:admin\` (403). ${groupsScope}`,
          security: bearer,
          parameters: [pathParam("id", "Participant group id.")],
          responses: {
            204: noContent,
            ...authErrors,
            403: errors[403]("The group-forming deadline has passed"),
            404: errors[404]("Participant group"),
            409: errors[409]("Групата има регистрирани участници"),
          },
        }),
        groups,
        async (c) => {
          await deleteParticipantGroupFn(
            { id: c.req.param("id") },
            editorOf(c.get("principal")),
            {
              participantGroupRepository:
                dependencies.participantGroupRepository,
              participationRepository: dependencies.participationRepository,
              categoryRepository: dependencies.categoryRepository,
            },
          );
          return c.body(null, 204);
        },
      )

      .patch(
        "/registrations/:registrationId/participant-group",
        describeRoute({
          tags: [T],
          summary: "Set a registration's group membership",
          description: `Assign (or clear with null) a registration's group in one category: the group's own category selects the participation (clearing names \`categoryId\`; absent means the main one). A person is in at most one group per category and may be in a different group in each; scores and turn-in follow membership for that category's criteria only. Refused for someone with no participation in the group's category, for someone marked „Няма да дойде“, into a full group, from another category, or (before the category's group-forming deadline) for a group that has turned in; after the deadline only \`scoring:admin\` changes groups, any group. In a group category a member who leaves loses their copy of the group's scores and its turn-in, and one who joins gets both. ${groupsScope}`,
          security: bearer,
          parameters: [pathParam("registrationId", "Registration id.")],
          responses: {
            200: envelope(
              "Updated registration",
              "registration",
              registrationResponseSchema,
            ),
            400: errors[400](),
            ...authErrors,
            403: errors[403]("The group-forming deadline has passed"),
            404: errors[404]("Registration or participant group"),
            409: errors[409](
              "Marked „Няма да дойде“, the group is full or of another category, or it has turned in",
            ),
          },
        }),
        groups,
        validateJson(assignParticipantGroupBodySchema, "Невалидна заявка"),
        async (c) => {
          // Membership is a read-then-write invariant (max size, turned in).
          const registration = await dependencies.unitOfWork.run(
            (scope) =>
              assignRegistrationToGroupFn(
                {
                  registrationId: c.req.param("registrationId"),
                  participantGroupId: c.req.valid("json").participantGroupId,
                  categoryId: c.req.valid("json").categoryId,
                },
                editorOf(c.get("principal")),
                scope,
              ),
            { isolationLevel: "serializable" },
          );
          if (!registration) {
            return c.json({ message: "Регистрацията не е намерена" }, 404);
          }
          return c.json({ registration: toRegistrationResponse(registration) });
        },
      )
  );
}
