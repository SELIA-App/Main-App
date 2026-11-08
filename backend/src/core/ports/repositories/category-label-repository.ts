import type {
  CategoryLabel,
  CreateCategoryLabelInput,
} from "../../entities/category-label";
import type { GenericRepository } from "./generic-repository";

export interface CategoryLabelRepository
  extends GenericRepository<CategoryLabel, CreateCategoryLabelInput> {
  /** One category's labels, in the order they are shown. */
  listByCategory(categoryId: string): Promise<CategoryLabel[]>;
  /**
   * The labels of these categories, each category's in shown order. Batched:
   * a whole list of categories is one query per chunk, not one per category.
   */
  listByCategories(categoryIds: string[]): Promise<CategoryLabel[]>;
  /** These labels by id, in one batched read (missing ids are simply absent). */
  listByIds(ids: string[]): Promise<CategoryLabel[]>;
}
