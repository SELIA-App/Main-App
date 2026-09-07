import type { CompanyDetails } from "../../entities/invoice";

export interface InvoiceGateway {
  getCompanyDetails(eik: string): Promise<CompanyDetails | null>;
}
