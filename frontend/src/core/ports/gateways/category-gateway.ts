import type { CategoryDto, CategoryLabelDto, CategoryLabelInput, ParticipationRole, ScoreCriterion, SubcategoryDto } from "../../entities";

export interface CreateCategoryInput {
  name: string;
  criteria?: ScoreCriterion[];
  additionalOnly?: boolean;
  hiddenFromPublic?: boolean;
  /** null: no restriction; otherwise at least one role. */
  allowedRoles?: ParticipationRole[] | null;
  /** null: no requirement. */
  requiresCategoryId?: string | null;
  labels?: CategoryLabelInput[];
}
export interface UpdateCategoryInput {
  name?: string;
  /** Omitted = criteria unchanged. */
  criteria?: ScoreCriterion[];
  additionalOnly?: boolean;
  hiddenFromPublic?: boolean;
  /** null: no restriction; otherwise at least one role. */
  allowedRoles?: ParticipationRole[] | null;
  /** null: no requirement. */
  requiresCategoryId?: string | null;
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
  /** Saves the category's whole list of labels; answers with the saved list. */
  setLabels(id: string, labels: CategoryLabelInput[]): Promise<CategoryLabelDto[]>;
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
