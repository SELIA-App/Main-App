import type { CategoryDto, EventDto } from "@/core/entities";
import type {
  CreateCategoryInput,
  CreateEventInput,
  EventGateway,
} from "@/core/ports";
import type { ApiClient } from "../apiClient";
import { apiRoutes } from "../routes";

export function createEventGateway(api: ApiClient): EventGateway {
  const routes = apiRoutes.events;
  return {
    async list() {
      return (await api.get<{ events: EventDto[] }>(routes.list)).events;
    },
    async listAll() {
      return (await api.get<{ events: EventDto[] }>(routes.all)).events;
    },
    async get(id) {
      return (await api.get<{ event: EventDto }>(routes.byId(id))).event;
    },
    async create(input: CreateEventInput) {
      return (await api.post<{ event: EventDto }>(routes.list, input)).event;
    },
    async update(id, input) {
      return (await api.patch<{ event: EventDto }>(routes.byId(id), input)).event;
    },
    async remove(id) {
      await api.del(routes.byId(id));
    },
    async listCategories(eventId) {
      return (
        await api.get<{ categories: CategoryDto[] }>(routes.categories(eventId))
      ).categories;
    },
    async listOwnedCategories(eventId) {
      return (
        await api.get<{ categories: CategoryDto[] }>(
          routes.ownedCategories(eventId),
        )
      ).categories;
    },
    async createCategory(eventId, input: CreateCategoryInput) {
      return (
        await api.post<{ category: CategoryDto }>(
          routes.categories(eventId),
          input,
        )
      ).category;
    },
    async copyDefaultCategories(eventId) {
      return (
        await api.post<{ categories: CategoryDto[] }>(
          routes.copyDefaultCategories(eventId),
          {},
        )
      ).categories;
    },
  };
}
