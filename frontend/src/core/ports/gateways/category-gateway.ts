import type { CategoryDto, ScoreCriterion, SubcategoryDto } from "../../entities";

export interface CreateCategoryInput {
  name: string;
  criteria?: ScoreCriterion[];
}
export interface UpdateCategoryInput {
  name?: string;
  /** Omitted = criteria unchanged. */
  criteria?: ScoreCriterion[];
}

export interface CreateSubcategoryInput {
  name: string;
  minGrade?: number | null;
  maxGrade?: number | null;
}
export interface UpdateSubcategoryInput {
  name?: string;
  minGrade?: number | null;
  maxGrade?: number | null;
}

/** Category edit/delete plus its grade groups (subcategories). */
export interface CategoryGateway {
  update(id: string, input: UpdateCategoryInput): Promise<CategoryDto>;
  remove(id: string): Promise<void>;
  listSubcategories(categoryId: string): Promise<SubcategoryDto[]>;
  createSubcategory(
    categoryId: string,
    input: CreateSubcategoryInput,
  ): Promise<SubcategoryDto>;
  updateSubcategory(
    id: string,
    input: UpdateSubcategoryInput,
  ): Promise<SubcategoryDto>;
  removeSubcategory(id: string): Promise<void>;
}
