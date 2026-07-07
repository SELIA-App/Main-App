import type { CategoryDto, SubcategoryDto } from "@/core/entities";
import type { CategoryGateway, CreateSubcategoryInput } from "@/core/ports";
import type { ApiClient } from "../apiClient";
import { apiRoutes } from "../routes";

export function createCategoryGateway(api: ApiClient): CategoryGateway {
  const routes = apiRoutes.categories;
  return {
    async update(id, input) {
      return (
        await api.patch<{ category: CategoryDto }>(routes.byId(id), input)
      ).category;
    },
    async remove(id) {
      await api.del(routes.byId(id));
    },
    async listSubcategories(categoryId) {
      return (
        await api.get<{ subcategories: SubcategoryDto[] }>(
          routes.subcategories(categoryId),
        )
      ).subcategories;
    },
    async createSubcategory(categoryId, input: CreateSubcategoryInput) {
      return (
        await api.post<{ subcategory: SubcategoryDto }>(
          routes.subcategories(categoryId),
          input,
        )
      ).subcategory;
    },
    async updateSubcategory(id, input) {
      return (
        await api.patch<{ subcategory: SubcategoryDto }>(
          apiRoutes.subcategories.byId(id),
          input,
        )
      ).subcategory;
    },
    async removeSubcategory(id) {
      await api.del(apiRoutes.subcategories.byId(id));
    },
  };
}
