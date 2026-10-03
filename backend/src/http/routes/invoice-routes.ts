import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { getCompanyDetailsFn } from "../../app/invoice/getCompanyDetailsFn";
import { requireUser } from "../middleware/auth-middleware";
import { bearer, errors, jsonResponse, Tags } from "../openapi/helpers";
import { companyDetailsSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

export function invoiceRoutes() {
  return new Hono<AppEnv>().get(
    "/invoice/company-details/:companyEik",
    describeRoute({
      tags: [Tags.invoice],
      summary: "Get company details from EIK",
      description:
        "Returns a company's name, address, MOL and VAT number from its EIK.",
      security: bearer,
      responses: {
        200: jsonResponse("Company is found", companyDetailsSchema),
        401: errors[401](),
        403: errors[403](),
        404: errors[404]("Company"),
      },
    }),
    requireUser(),
    async (c) => {
      const details = await getCompanyDetailsFn(c.req.param("companyEik"));
      return details != null
        ? c.json(details)
        : c.json(
            { message: "Company is either not found or is inactive" },
            404,
          );
    },
  );
}
