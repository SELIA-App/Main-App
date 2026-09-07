import type { InvoiceGateway } from "@/core/ports";
import { ApiError, type ApiClient, unwrap } from "../apiClient";

export function createInvoiceGateway(api: ApiClient): InvoiceGateway {
  return {
    async getCompanyDetails(companyEik) {
      try {
        return (await unwrap(api.invoice["company-details"][":companyEik"].$get({
          param: { companyEik }
        })));
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    }
  };
}
