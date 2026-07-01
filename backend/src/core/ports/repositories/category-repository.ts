import type { Category, CreateCategoryInput } from "../../entities/category";
import type { GenericRepository } from "./generic-repository";

export interface CategoryRepository
  extends GenericRepository<Category, CreateCategoryInput> {
  listByEvent(eventId: string): Promise<Category[]>;
  findByEventAndSlug(eventId: string, slug: string): Promise<Category | null>;
}
