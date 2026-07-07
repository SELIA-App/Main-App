import type { CategoryDto, EventTypeDto } from "@/core/entities";
import type {
  CreateCategoryInput,
  CreateEventTypeInput,
  EventTypeGateway,
} from "@/core/ports";
import type { ApiClient } from "../apiClient";
import { apiRoutes } from "../routes";

export function createEventTypeGateway(api: ApiClient): EventTypeGateway {
  const routes = apiRoutes.eventTypes;
  return {
    async list() {
      return (await api.get<{ eventTypes: EventTypeDto[] }>(routes.list))
        .eventTypes;
    },
    async create(input: CreateEventTypeInput) {
      return (await api.post<{ eventType: EventTypeDto }>(routes.list, input))
        .eventType;
    },
    async update(id, input) {
      return (
        await api.patch<{ eventType: EventTypeDto }>(routes.byId(id), input)
      ).eventType;
    },
    async remove(id) {
      await api.del(routes.byId(id));
    },
    async listCategories(typeId) {
      return (
        await api.get<{ categories: CategoryDto[] }>(routes.categories(typeId))
      ).categories;
    },
    async createCategory(typeId, input: CreateCategoryInput) {
      return (
        await api.post<{ category: CategoryDto }>(
          routes.categories(typeId),
          input,
        )
      ).category;
    },
  };
}
