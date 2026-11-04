import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { listEmptyAccountsFn } from "../../app/participant/listEmptyAccountsFn";
import {
  changeRolesFn,
  findRoleHolderFn,
  listAllRolesFn,
  listRoleHoldersFn,
  renameAccountFn,
  searchRoleAccountsFn,
} from "../../app/shared/roleFns";
import { createSignInAccountFn } from "../../app/shared/signInAccountFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  accountNamesBodySchema,
  accountSearchQuerySchema,
  createSignInAccountBodySchema,
  grantableRoleSchema,
  roleChangeBodySchema,
  roleHolderSchema,
  signInCredentialsSchema,
} from "../../core";
import { requireScopes } from "../middleware/auth-middleware";
import {
  envelope,
  errors,
  bearer,
  pathParam,
  Tags,
  validateJson,
  validateParam,
  validateQuery,
} from "../openapi/helpers";
import { emptyAccountSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

const adminScope = "Requires `system:admin`.";
const authErrors = { 401: errors[401](), 403: errors[403]() };
const subjectParams = z.object({ subject: z.string().min(1) });

export function accountRoutes(dependencies: ServerDependencies) {
  const admin = requireScopes("system:admin");

  return new Hono<AppEnv>()
    .get(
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
      admin,
      async (c) => {
        const accounts = await listEmptyAccountsFn({
          participantDirectory: dependencies.participantDirectory,
          registrationRepository: dependencies.registrationRepository,
        });
        return c.json({ accounts });
      },
    )

    // „Потребители с роли“ (ADR 0010): here every role of ours may be changed.
    .get(
      "/accounts/with-roles",
      describeRoute({
        tags: [Tags.accounts],
        summary: "List the accounts holding our roles",
        description: `Every account holding at least one of our roles (User roles carrying a permission of this API), with those roles; by name. ${adminScope}`,
        security: bearer,
        responses: {
          200: envelope("Accounts with roles", "accounts", roleHolderSchema.array()),
          ...authErrors,
        },
      }),
      admin,
      async (c) => {
        const accounts = await listRoleHoldersFn(dependencies);
        return c.json({ accounts });
      },
    )

    .get(
      "/accounts/roles",
      describeRoute({
        tags: [Tags.accounts],
        summary: "List the roles that can be given",
        description: `Our roles by name, every one \`grantable\`: on this page all of them may be given. ${adminScope}`,
        security: bearer,
        responses: {
          200: envelope("Roles", "roles", grantableRoleSchema.array()),
          ...authErrors,
        },
      }),
      admin,
      async (c) => {
        const roles = await listAllRolesFn(dependencies);
        return c.json({ roles });
      },
    )

    .get(
      "/accounts/search",
      describeRoute({
        tags: [Tags.accounts],
        summary: "Find accounts to give a role",
        description: `Any accounts whose name, username, e-mail or phone contains \`q\` (at least 3 characters), at most 20, each with the roles of ours it holds. ${adminScope}`,
        security: bearer,
        responses: {
          200: envelope("Accounts", "accounts", roleHolderSchema.array()),
          400: errors[400]("Invalid query"),
          ...authErrors,
        },
      }),
      admin,
      validateQuery(accountSearchQuerySchema),
      async (c) => {
        const accounts = await searchRoleAccountsFn(
          { query: c.req.valid("query").q },
          dependencies,
        );
        return c.json({ accounts });
      },
    )

    .post(
      "/accounts",
      describeRoute({
        tags: [Tags.accounts],
        summary: "Make an account for someone",
        description: `For someone with no account yet: makes a Logto account (given and family name, e-mail, phone) with a generated 12-character password and no role. Returns the credentials once; the password is kept nowhere. 409 when the e-mail or the phone already has an account, with those accounts in \`issues.accounts\`. Only the names of the body are kept in the audit trail. ${adminScope}`,
        security: bearer,
        responses: {
          201: envelope("The credentials to hand over", "credentials", signInCredentialsSchema),
          400: errors[400]("Invalid body, e-mail or phone"),
          ...authErrors,
          409: errors[409]("The e-mail or the phone already has an account"),
        },
      }),
      admin,
      validateJson(createSignInAccountBodySchema, "Невалиден профил"),
      async (c) => {
        const credentials = await createSignInAccountFn(
          c.req.valid("json"),
          dependencies,
        );
        return c.json({ credentials }, 201);
      },
    )

    .patch(
      "/accounts/:subject/roles",
      describeRoute({
        tags: [Tags.accounts],
        summary: "Give and take an account's roles",
        description: `Gives the account the roles of ours in \`add\` it lacks and takes those in \`remove\` it holds; each role is named by id and name, so the audit trail shows what changed. Every role of ours may be changed here; they take effect at the account's next sign-in. 400 for a role that is not ours (or whose name is not that role's), 403 for one's own account. Returns the account with its roles. ${adminScope}`,
        security: bearer,
        parameters: [pathParam("subject", "Logto subject of the account.")],
        responses: {
          200: envelope("The account", "account", roleHolderSchema),
          400: errors[400]("Invalid body, or a role is not one of ours"),
          401: errors[401](),
          403: errors[403]("Missing permission, or one's own account"),
        },
      }),
      admin,
      validateParam(subjectParams),
      validateJson(roleChangeBodySchema, "Невалидни роли"),
      async (c) => {
        const { subject } = c.req.valid("param");
        const { add, remove } = c.req.valid("json");
        await changeRolesFn(
          {
            subject,
            actor: c.get("principal").subject,
            add,
            remove,
            mayChange: () => true,
          },
          dependencies,
        );
        const account = await findRoleHolderFn({ subject }, dependencies);
        return c.json({ account });
      },
    )

    .patch(
      "/accounts/:subject/names",
      describeRoute({
        tags: [Tags.accounts],
        summary: "Correct an account's names",
        description: `Sets the account's given and family name in Logto and makes its display name from them again (a middle name it has is kept between them). One's own names may be corrected too. Returns the account with its roles. ${adminScope}`,
        security: bearer,
        parameters: [pathParam("subject", "Logto subject of the account.")],
        responses: {
          200: envelope("The account", "account", roleHolderSchema),
          400: errors[400]("Invalid body"),
          ...authErrors,
          404: errors[404]("Account"),
        },
      }),
      admin,
      validateParam(subjectParams),
      validateJson(accountNamesBodySchema, "Невалидни имена"),
      async (c) => {
        const { subject } = c.req.valid("param");
        await renameAccountFn({ subject, ...c.req.valid("json") }, dependencies);
        const account = await findRoleHolderFn({ subject }, dependencies);
        return c.json({ account });
      },
    );
}
