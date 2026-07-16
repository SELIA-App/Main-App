import type { EventTypeGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createEventTypeGateway(api: ApiClient): EventTypeGateway {
  return {
    async list() {
      return (await unwrap(api["event-types"].$get())).eventTypes;
    },
    async create(input) {
      return (await unwrap(api["event-types"].$post({ json: input }))).eventType;
    },
    async update(id, input) {
      return (
        await unwrap(
          api["event-types"][":id"].$patch({ param: { id }, json: input }),
        )
      ).eventType;
    },
    async remove(id) {
      await unwrap(api["event-types"][":id"].$delete({ param: { id } }));
    },
    async listCategories(typeId) {
      return (
        await unwrap(
          api["event-types"][":typeId"].categories.$get({ param: { typeId } }),
        )
      ).categories;
    },
    async createCategory(typeId, input) {
      return (
        await unwrap(
          api["event-types"][":typeId"].categories.$post({
            param: { typeId },
            json: input,
          }),
        )
      ).category;
    },
  };
}
