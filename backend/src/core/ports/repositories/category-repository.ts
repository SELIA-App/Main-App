import type { Category, CreateCategoryInput } from "../../entities/category";
import type { GenericRepository } from "./generic-repository";

export interface CategoryRepository
  extends GenericRepository<Category, CreateCategoryInput> {
  listByEventType(eventTypeId: string): Promise<Category[]>;
  listByEvent(eventId: string): Promise<Category[]>;
  findByTypeAndSlug(
    eventTypeId: string,
    slug: string,
  ): Promise<Category | null>;
}
