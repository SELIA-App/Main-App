import type {
  CreateSubcategoryInput,
  Subcategory,
} from "../../entities/subcategory";
import type { GenericRepository } from "./generic-repository";

export interface SubcategoryRepository
  extends GenericRepository<Subcategory, CreateSubcategoryInput> {
  listByCategory(categoryId: string): Promise<Subcategory[]>;
}
