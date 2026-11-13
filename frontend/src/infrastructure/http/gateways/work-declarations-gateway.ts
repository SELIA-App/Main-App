import type { WorkDeclarationsGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createWorkDeclarationsGateway(api: ApiClient): WorkDeclarationsGateway {
  const declaration = api["work-declarations"][":id"];
  const signature = api["work-declaration-signatures"][":id"];
  return {
    async list() {
      return (await unwrap(api["work-declarations"].$get())).declarations;
    },
    async create(input) {
      return (await unwrap(api["work-declarations"].$post({ json: input }))).declaration;
    },
    async update(id, change) {
      return (
        await unwrap(declaration.$patch({ param: { id }, json: change }))
      ).declaration;
    },
    async remove(id) {
      await unwrap(declaration.$delete({ param: { id } }));
    },
    async listSigners() {
      return (await unwrap(api["work-declarations"].signers.$get())).signers;
    },
    async sign(input) {
      await unwrap(api["work-declaration-signatures"].$post({ json: input }));
    },
    async changeSignedOn(id, signedOn) {
      await unwrap(signature.$patch({ param: { id }, json: { signedOn } }));
    },
    async removeSignature(id) {
      await unwrap(signature.$delete({ param: { id } }));
    },
  };
}
