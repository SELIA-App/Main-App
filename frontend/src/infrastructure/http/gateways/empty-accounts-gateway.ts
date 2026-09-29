import type { EmptyAccountsGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createEmptyAccountsGateway(
  api: ApiClient,
): EmptyAccountsGateway {
  return {
    async listEmpty() {
      return (await unwrap(api.accounts.empty.$get())).accounts;
    },
  };
}
