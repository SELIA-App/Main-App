export interface SubcategoryDto {
  id: string;
  categoryId: string;
  name: string;
  minGrade: number | null;
  maxGrade: number | null;
  createdAt: string;
  updatedAt: string;
}
