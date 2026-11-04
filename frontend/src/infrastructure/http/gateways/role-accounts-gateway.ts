import type { RoleAccountsGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createRoleAccountsGateway(api: ApiClient): RoleAccountsGateway {
  return {
    async list() {
      return (await unwrap(api.accounts["with-roles"].$get())).accounts;
    },
    async listRoles() {
      return (await unwrap(api.accounts.roles.$get())).roles;
    },
    async search(q) {
      return (await unwrap(api.accounts.search.$get({ query: { q } }))).accounts;
    },
    async create(input) {
      return (await unwrap(api.accounts.$post({ json: input }))).credentials;
    },
    async rename(subject, names) {
      return (
        await unwrap(
          api.accounts[":subject"].names.$patch({ param: { subject }, json: names }),
        )
      ).account;
    },
    async changeRoles(subject, change) {
      return (
        await unwrap(
          api.accounts[":subject"].roles.$patch({ param: { subject }, json: change }),
        )
      ).account;
    },
  };
}
