import type { EventGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createEventGateway(api: ApiClient): EventGateway {
  return {
    async list() {
      return (await unwrap(api.events.$get())).events;
    },
    async listAll() {
      return (await unwrap(api.admin.events.$get())).events;
    },
    async get(id) {
      return (await unwrap(api.events[":id"].$get({ param: { id } }))).event;
    },
    async create(input) {
      return (await unwrap(api.events.$post({ json: input }))).event;
    },
    async update(id, input) {
      return (
        await unwrap(api.events[":id"].$patch({ param: { id }, json: input }))
      ).event;
    },
    async remove(id) {
      await unwrap(api.events[":id"].$delete({ param: { id } }));
    },
    async listCategories(eventId) {
      return (
        await unwrap(
          api.events[":eventId"].categories.$get({
            param: { eventId },
            query: {},
          }),
        )
      ).categories;
    },
    async listOwnedCategories(eventId) {
      return (
        await unwrap(
          api.events[":eventId"].categories.$get({
            param: { eventId },
            query: { scope: "own" },
          }),
        )
      ).categories;
    },
    async createCategory(eventId, input) {
      return (
        await unwrap(
          api.events[":eventId"].categories.$post({
            param: { eventId },
            json: input,
          }),
        )
      ).category;
    },
    async copyDefaultCategories(eventId) {
      return (
        await unwrap(
          api.events[":eventId"].categories["copy-defaults"].$post({
            param: { eventId },
          }),
        )
      ).categories;
    },
  };
}
