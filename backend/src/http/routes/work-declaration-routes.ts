import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import {
  createWorkDeclarationFn,
  createWorkDeclarationSignatureFn,
  deleteWorkDeclarationFn,
  deleteWorkDeclarationSignatureFn,
  listWorkDeclarationSignersFn,
  listWorkDeclarationsFn,
  updateWorkDeclarationFn,
  updateWorkDeclarationSignatureFn,
} from "../../app/work-declaration/workDeclarationFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  createWorkDeclarationBodySchema,
  createWorkDeclarationSignatureBodySchema,
  updateWorkDeclarationBodySchema,
  updateWorkDeclarationSignatureBodySchema,
  workDeclarationSchema,
  workDeclarationSignatureSchema,
  workDeclarationSignerSchema,
  workDeclarationViewSchema,
} from "../../core";
import { requireScopes } from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  noContent,
  pathParam,
  Tags,
  validateJson,
  validateParam,
} from "../openapi/helpers";
import type { AppEnv } from "../types";

const T = Tags.workDeclarations;
const adminScope = "Requires `system:admin`.";
const authErrors = { 401: errors[401](), 403: errors[403]() };

const idParams = z.object({ id: z.uuid() });
const declarationIdParam = pathParam("id", "Work declaration id.");
const signatureIdParam = pathParam("id", "Signature id.");

/**
 * Work declarations (System module, `system:admin`): the declarations people
 * sign because they work on our contests, and every signing of them, recorded
 * by staff. They belong to no event. Validity is computed from the latest
 * signing and the declaration's term (expiring soon: 14 days or fewer left).
 */
export function workDeclarationRoutes(dependencies: ServerDependencies) {
  const admin = requireScopes("system:admin");
  const { unitOfWork, clock, participantDirectory } = dependencies;

  return new Hono<AppEnv>()
    .get(
      "/work-declarations",
      describeRoute({
        tags: [T],
        summary: "List work declarations",
        description: `Every declaration, archived ones last, each by name, with how many people's latest signature is valid, expiring soon (14 days or fewer left) or expired. ${adminScope}`,
        security: bearer,
        responses: {
          200: envelope(
            "Work declarations",
            "declarations",
            z.array(workDeclarationViewSchema),
          ),
          ...authErrors,
        },
      }),
      admin,
      async (c) => {
        const declarations = await listWorkDeclarationsFn(dependencies);
        return c.json({ declarations });
      },
    )

    .post(
      "/work-declarations",
      describeRoute({
        tags: [T],
        summary: "Create a work declaration",
        description: `A name (unique), an optional description and an optional term in days after which a signature expires (null: never). ${adminScope}`,
        security: bearer,
        responses: {
          201: envelope("Created declaration", "declaration", workDeclarationSchema),
          400: errors[400](),
          ...authErrors,
          409: errors[409]("The name is taken"),
        },
      }),
      admin,
      validateJson(createWorkDeclarationBodySchema, "Невалидни данни за декларация"),
      async (c) => {
        const body = c.req.valid("json");
        const declaration = await unitOfWork.run(
          (scope) => createWorkDeclarationFn(body, scope),
          { isolationLevel: "serializable" },
        );
        return c.json({ declaration }, 201);
      },
    )

    .patch(
      "/work-declarations/:id",
      describeRoute({
        tags: [T],
        summary: "Change a work declaration",
        description: `Rename, describe, set the term of (applies to every signature already recorded), archive (\`archived: true\`: it can no longer be signed) or bring back a declaration. ${adminScope}`,
        security: bearer,
        parameters: [declarationIdParam],
        responses: {
          200: envelope("Updated declaration", "declaration", workDeclarationSchema),
          400: errors[400](),
          ...authErrors,
          404: errors[404]("Work declaration"),
          409: errors[409]("The name is taken"),
        },
      }),
      admin,
      validateParam(idParams),
      validateJson(updateWorkDeclarationBodySchema, "Невалидни данни за декларация"),
      async (c) => {
        const { id } = c.req.valid("param");
        const body = c.req.valid("json");
        const declaration = await unitOfWork.run(
          (scope) => updateWorkDeclarationFn({ id, body }, { ...scope, clock }),
          { isolationLevel: "serializable" },
        );
        return c.json({ declaration });
      },
    )

    .delete(
      "/work-declarations/:id",
      describeRoute({
        tags: [T],
        summary: "Delete a work declaration",
        description: `Only one nobody signed; a signed one is refused with 409 and is archived instead. ${adminScope}`,
        security: bearer,
        parameters: [declarationIdParam],
        responses: {
          204: noContent,
          400: errors[400]("Invalid route parameters"),
          ...authErrors,
          404: errors[404]("Work declaration"),
          409: errors[409]("The declaration has signatures"),
        },
      }),
      admin,
      validateParam(idParams),
      async (c) => {
        const { id } = c.req.valid("param");
        await unitOfWork.run((scope) => deleteWorkDeclarationFn({ id }, scope), {
          isolationLevel: "serializable",
        });
        return c.body(null, 204);
      },
    )

    .get(
      "/work-declarations/signers",
      describeRoute({
        tags: [T],
        summary: "List everyone who signed a work declaration",
        description: `Each account with at least one signature, by name, with all of their signatures (newest first): its last valid day, status, whether it is the latest of that declaration (\`current\`) and whether it is active (current, not expired, declaration not archived). ${adminScope}`,
        security: bearer,
        responses: {
          200: envelope("Signers", "signers", z.array(workDeclarationSignerSchema)),
          ...authErrors,
        },
      }),
      admin,
      async (c) => {
        const signers = await listWorkDeclarationSignersFn(dependencies);
        return c.json({ signers });
      },
    )

    .post(
      "/work-declaration-signatures",
      describeRoute({
        tags: [T],
        summary: "Record a signature",
        description: `An account signed a declaration on a date (not in the future). The declaration is named by id and its current name, so the audit trail shows which one was signed. An earlier signing stays as history. Refused with 404 for an unknown declaration or a name that is not its own, 409 for an archived declaration or a date already recorded for that person and declaration. ${adminScope}`,
        security: bearer,
        responses: {
          201: envelope("Recorded signature", "signature", workDeclarationSignatureSchema),
          400: errors[400]("Invalid body, a date in the future or an unknown account"),
          ...authErrors,
          404: errors[404]("Work declaration (unknown id or not its name)"),
          409: errors[409]("Archived declaration or the date is already recorded"),
        },
      }),
      admin,
      validateJson(createWorkDeclarationSignatureBodySchema, "Невалидни данни за подпис"),
      async (c) => {
        const body = c.req.valid("json");
        const actor = c.get("principal").subject;
        const signature = await unitOfWork.run(
          (scope) =>
            createWorkDeclarationSignatureFn(
              { ...body, actor },
              { ...scope, clock, participantDirectory },
            ),
          { isolationLevel: "serializable" },
        );
        return c.json({ signature }, 201);
      },
    )

    .patch(
      "/work-declaration-signatures/:id",
      describeRoute({
        tags: [T],
        summary: "Correct the date of a signature",
        description: `The date may not be in the future nor one already recorded for that person and declaration. ${adminScope}`,
        security: bearer,
        parameters: [signatureIdParam],
        responses: {
          200: envelope("Updated signature", "signature", workDeclarationSignatureSchema),
          400: errors[400]("Invalid body or a date in the future"),
          ...authErrors,
          404: errors[404]("Signature"),
          409: errors[409]("The date is already recorded"),
        },
      }),
      admin,
      validateParam(idParams),
      validateJson(updateWorkDeclarationSignatureBodySchema, "Невалидни данни за подпис"),
      async (c) => {
        const { id } = c.req.valid("param");
        const { signedOn } = c.req.valid("json");
        const signature = await unitOfWork.run(
          (scope) =>
            updateWorkDeclarationSignatureFn({ id, signedOn }, { ...scope, clock }),
          { isolationLevel: "serializable" },
        );
        return c.json({ signature });
      },
    )

    .delete(
      "/work-declaration-signatures/:id",
      describeRoute({
        tags: [T],
        summary: "Remove a signature",
        description: `For a signature recorded by mistake. ${adminScope}`,
        security: bearer,
        parameters: [signatureIdParam],
        responses: {
          204: noContent,
          400: errors[400]("Invalid route parameters"),
          ...authErrors,
          404: errors[404]("Signature"),
        },
      }),
      admin,
      validateParam(idParams),
      async (c) => {
        const { id } = c.req.valid("param");
        await deleteWorkDeclarationSignatureFn({ id }, dependencies);
        return c.body(null, 204);
      },
    );
}
