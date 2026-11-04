import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import {
  addTeamMembersFn,
  changeTeamMemberRolesFn,
  createTeamAccountFn,
  listTeamFn,
  listTeamRolesFn,
  removeTeamMemberFn,
  searchTeamCandidatesFn,
} from "../../app/team/teamFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  addTeamMembersBodySchema,
  createSignInAccountBodySchema,
  grantableRoleSchema,
  roleChangeBodySchema,
  signInCredentialsSchema,
  teamCandidateSchema,
  teamCandidatesQuerySchema,
  teamMemberViewSchema,
} from "../../core";
import { requireAnyScope, requireScopes } from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  noContent,
  pathParam,
  Tags,
  validateJson,
  validateParam,
  validateQuery,
} from "../openapi/helpers";
import type { AppEnv } from "../types";

const T = Tags.team;
const adminScope = "Requires `events:admin`.";
const authErrors = { 401: errors[401](), 403: errors[403]() };

const eventParams = z.object({ eventId: z.uuid() });
const memberParams = eventParams.extend({ subject: z.string().min(1) });

const eventIdParam = pathParam("eventId", "Event id.");
const subjectParam = pathParam("subject", "Logto subject of the member.");

/**
 * The Event team (ADR 0009): the accounts the Organizer adds by hand to one
 * event. Schedule Owners and bus escorts are chosen from it, so the module
 * admins who choose them read it too. Being on it grants no permission.
 */
export function teamRoutes(dependencies: ServerDependencies) {
  const admin = requireScopes("events:admin");
  const { unitOfWork } = dependencies;

  return new Hono<AppEnv>()
    .get(
      "/events/:eventId/team",
      describeRoute({
        tags: [T],
        summary: "List the event's team",
        description:
          "Each member with our roles (User roles carrying a permission of this API), whether they are Staff, whether they hold the bus escort's role, whether they have a registration for the event that is not cancelled, and their Owner and escort assignments. Sorted by name. Requires `events:admin`, `schedule:admin` or `logistics:admin` (the Owner and escort pickers).",
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          200: envelope("Team", "members", z.array(teamMemberViewSchema)),
          400: errors[400]("Invalid route parameters"),
          ...authErrors,
          404: errors[404]("Event"),
        },
      }),
      requireAnyScope("events:admin", "schedule:admin", "logistics:admin"),
      validateParam(eventParams),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const members = await listTeamFn({ eventId }, dependencies);
        return c.json({ members });
      },
    )

    .get(
      "/events/:eventId/team/candidates",
      describeRoute({
        tags: [T],
        summary: "Find accounts to add to the team",
        description: `Accounts whose name, username, e-mail or phone contains \`q\` (at least 3 characters), at most 20. Accounts with a registration for the event that is not cancelled are left out. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          200: envelope("Candidates", "candidates", z.array(teamCandidateSchema)),
          400: errors[400]("Invalid route parameters or query"),
          ...authErrors,
          404: errors[404]("Event"),
        },
      }),
      admin,
      validateParam(eventParams),
      validateQuery(teamCandidatesQuerySchema),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const { q } = c.req.valid("query");
        const candidates = await searchTeamCandidatesFn(
          { eventId, query: q },
          dependencies,
        );
        return c.json({ candidates });
      },
    )

    .get(
      "/events/:eventId/team/roles",
      describeRoute({
        tags: [T],
        summary: "List the roles a member can be given",
        description: `Our roles (User roles carrying a permission of this API), sorted by name, each with \`grantable\`: whether the caller may give and take it — every permission of the role is one the caller holds or a function of a module they administer (\`<module>:admin\`); \`events:delete\` and \`service:*\` only their holders pass on. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          200: envelope("Roles", "roles", z.array(grantableRoleSchema)),
          400: errors[400]("Invalid route parameters"),
          ...authErrors,
          404: errors[404]("Event"),
        },
      }),
      admin,
      validateParam(eventParams),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const roles = await listTeamRolesFn(
          { eventId, scopes: c.get("principal").scopes },
          dependencies,
        );
        return c.json({ roles });
      },
    )

    .patch(
      "/events/:eventId/team/:subject/roles",
      describeRoute({
        tags: [T],
        summary: "Give and take a member's roles",
        description: `Gives the member the roles of ours in \`add\` they lack and takes those in \`remove\` they hold; each role is named by id and name, so the audit trail shows what changed. The roles belong to the account, so they apply in every event; they take effect at the member's next sign-in. 400 for a role that is not ours (or whose name is not that role's), 403 when a role that would change is not \`grantable\` for the caller (see \`GET /events/:eventId/team/roles\`) or for one's own account. Returns the whole team. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam, subjectParam],
        responses: {
          200: envelope("Team", "members", z.array(teamMemberViewSchema)),
          400: errors[400]("Invalid body, or a role is not one of ours"),
          401: errors[401](),
          403: errors[403]("Missing permission, a role the caller may not change, or one's own account"),
          404: errors[404]("Event, or the account is not on its team"),
        },
      }),
      admin,
      validateParam(memberParams),
      validateJson(roleChangeBodySchema, "Невалидни роли"),
      async (c) => {
        const { eventId, subject } = c.req.valid("param");
        const { add, remove } = c.req.valid("json");
        await changeTeamMemberRolesFn(
          {
            eventId,
            subject,
            add,
            remove,
            actor: c.get("principal").subject,
            scopes: c.get("principal").scopes,
          },
          dependencies,
        );
        const members = await listTeamFn({ eventId }, dependencies);
        return c.json({ members });
      },
    )

    .post(
      "/events/:eventId/team",
      describeRoute({
        tags: [T],
        summary: "Add accounts to the team",
        description: `Members already on the team stay as they are. Also how a team is copied from another event. Returns the whole team. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          200: envelope("Team", "members", z.array(teamMemberViewSchema)),
          400: errors[400]("Invalid body, or an account does not exist"),
          ...authErrors,
          404: errors[404]("Event"),
        },
      }),
      admin,
      validateParam(eventParams),
      validateJson(addTeamMembersBodySchema, "Невалиден екип"),
      async (c) => {
        const { eventId } = c.req.valid("param");
        await addTeamMembersFn(
          {
            eventId,
            subjects: c.req.valid("json").subjects,
            actor: c.get("principal").subject,
          },
          dependencies,
        );
        const members = await listTeamFn({ eventId }, dependencies);
        return c.json({ members });
      },
    )

    .post(
      "/events/:eventId/team/accounts",
      describeRoute({
        tags: [T],
        summary: "Make an account for someone and add them to the team",
        description: `For someone with no account yet: makes a Logto account (given and family name, e-mail, phone) with a generated 12-character password and adds it to the team, with no role. Returns the credentials once; the password is kept nowhere. 409 when the e-mail or the phone already has an account, with those accounts in \`issues.accounts\` (two when they belong to different people). ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam],
        responses: {
          201: envelope("The credentials to hand over", "credentials", signInCredentialsSchema),
          400: errors[400]("Invalid body, e-mail or phone"),
          ...authErrors,
          404: errors[404]("Event"),
          409: errors[409]("The e-mail or the phone already has an account"),
        },
      }),
      admin,
      validateParam(eventParams),
      validateJson(createSignInAccountBodySchema, "Невалиден профил"),
      async (c) => {
        const { eventId } = c.req.valid("param");
        const credentials = await createTeamAccountFn(
          {
            eventId,
            input: c.req.valid("json"),
            actor: c.get("principal").subject,
          },
          dependencies,
        );
        return c.json({ credentials }, 201);
      },
    )

    .delete(
      "/events/:eventId/team/:subject",
      describeRoute({
        tags: [T],
        summary: "Remove a member from the team",
        description: `Refused with 409 while they are an Owner of an entry that is not withdrawn or escort a coach of the event. Roles in Logto are not touched. ${adminScope}`,
        security: bearer,
        parameters: [eventIdParam, subjectParam],
        responses: {
          204: noContent,
          400: errors[400]("Invalid route parameters"),
          ...authErrors,
          404: errors[404]("Event"),
          409: errors[409]("The member is an Owner or an escort"),
        },
      }),
      admin,
      validateParam(memberParams),
      async (c) => {
        const { eventId, subject } = c.req.valid("param");
        await unitOfWork.run(
          (scope) =>
            removeTeamMemberFn({ eventId, subject }, scope),
          { isolationLevel: "serializable" },
        );
        return c.body(null, 204);
      },
    );
}
