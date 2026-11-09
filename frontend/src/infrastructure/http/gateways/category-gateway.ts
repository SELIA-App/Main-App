import type { CategoryGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createCategoryGateway(api: ApiClient): CategoryGateway {
  return {
    async update(id, input) {
      return (
        await unwrap(
          api.categories[":id"].$patch({ param: { id }, json: input }),
        )
      ).category;
    },
    async setLabels(id, labels) {
      return (
        await unwrap(
          api.categories[":id"].labels.$put({ param: { id }, json: { labels } }),
        )
      ).labels;
    },
    async remove(id) {
      await unwrap(api.categories[":id"].$delete({ param: { id } }));
    },
    async listSubcategories(categoryId) {
      return (
        await unwrap(
          api.categories[":categoryId"].subcategories.$get({
            param: { categoryId },
          }),
        )
      ).subcategories;
    },
    async createSubcategory(categoryId, input) {
      return (
        await unwrap(
          api.categories[":categoryId"].subcategories.$post({
            param: { categoryId },
            json: input,
          }),
        )
      ).subcategory;
    },
    async updateSubcategory(id, input) {
      return (
        await unwrap(
          api.subcategories[":id"].$patch({ param: { id }, json: input }),
        )
      ).subcategory;
    },
    async removeSubcategory(id) {
      await unwrap(api.subcategories[":id"].$delete({ param: { id } }));
    },
  };
}
