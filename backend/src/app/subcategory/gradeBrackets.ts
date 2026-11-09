import type { Subcategory } from "../../core";

/**
 * The grade brackets (divisions) of one category that fit a grade. The one
 * rule for placing a student in a division, used wherever a main or an
 * additional participation is made. A bracket without a bound is open on that
 * side.
 */
export function bracketsForGrade<
  T extends Pick<Subcategory, "minGrade" | "maxGrade">,
>(subcategories: T[], grade: number): T[] {
  return subcategories.filter(
    (s) =>
      (s.minGrade === null || grade >= s.minGrade) &&
      (s.maxGrade === null || grade <= s.maxGrade),
  );
}
