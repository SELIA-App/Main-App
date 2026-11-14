import { describe, expect, test } from "bun:test";
import { additionalCategoriesOf } from "../../src/app/registration/listParticipantsFn";
import { mainParticipationOf } from "../support/participations";

const names = new Map([
  ["c-main", "Програмиране"],
  ["c-1", "Анекдот"],
  ["c-2", "Рецитал"],
]);

const extra = (id: string, categoryId: string) => ({
  ...mainParticipationOf("r", { categoryId }),
  id,
  isMain: false,
});

describe("additionalCategoriesOf", () => {
  test("lists only the additional participations, in the order added, never the main one", () => {
    const registration = {
      participations: [
        mainParticipationOf("r", { categoryId: "c-main" }),
        extra("p1", "c-1"),
        extra("p2", "c-2"),
      ],
    };
    expect(additionalCategoriesOf(registration, names)).toEqual([
      { participationId: "p1", categoryId: "c-1", name: "Анекдот" },
      { participationId: "p2", categoryId: "c-2", name: "Рецитал" },
    ]);
  });

  test("a registration with only a main participation has none", () => {
    expect(
      additionalCategoriesOf({ participations: [mainParticipationOf("r")] }, names),
    ).toEqual([]);
  });

});
