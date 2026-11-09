import {
  DomainError,
  mainParticipation,
  type CategoryRepository,
  type CriterionRepository,
  type Participation,
  type Registration,
  type ScoreRepository,
} from "../../core";
import { ParticipationRuleError } from "./participationFns";

/**
 * Changing the main category would leave additional participations without the
 * category they require, and the caller did not say what to do with them. The
 * body (`issues`) lists all of the person's participations so the screen can
 * show them and ask; `affectedParticipationIds` are the ones that need a
 * decision.
 */
export class MainCategoryChangeAffectsParticipationsError extends DomainError {
  readonly status = 409 as const;
  constructor(readonly issues: MainCategoryChangeIssues) {
    super(
      "Промяната засяга допълнителни участия, които изискват сменена или премахната категория. Изберете кои да се премахнат",
    );
  }
}

/**
 * The main participation has a turn-in or scores in its category, which a
 * change of the main category would leave behind on the old category's
 * criteria. Staff remove the turn-in first.
 */
export class MainCategoryHasWorkError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Основната категория не може да се смени, докато участието има предадена работа или оценки. Първо махнете предаването на работата.",
  ) {
    super(message);
  }
}

/** What a participant is told: they cannot take the turn-in back themselves. */
export const MAIN_CATEGORY_HAS_WORK_FOR_PARTICIPANT =
  "Основната категория не може да се смени, докато имате предадена работа или оценки. Свържете се с организаторите";

/**
 * Refuses leaving a main category whose participation is turned in or scored.
 * `message` overrides the staff wording for another caller.
 */
export async function assertMainParticipationHasNoWork(
  registration: Registration,
  currentCategoryId: string,
  dependencies: {
    criterionRepository: Pick<CriterionRepository, "listByEventCategory">;
    scoreRepository: Pick<ScoreRepository, "getAll">;
  },
  message?: string,
): Promise<void> {
  if (mainParticipation(registration).turnedInAt !== null) {
    throw new MainCategoryHasWorkError(message);
  }
  const criteria = await dependencies.criterionRepository.listByEventCategory(
    registration.eventId,
    currentCategoryId,
  );
  if (criteria.length === 0) return;
  const scores = await dependencies.scoreRepository.getAll({
    constraints: [
      { field: "registrationId", operator: "eq", value: registration.id },
      {
        field: "criterionId",
        operator: "in",
        value: criteria.map((criterion) => criterion.id),
      },
    ],
  });
  if (scores.length > 0) throw new MainCategoryHasWorkError(message);
}

/** A participant changing their own main category may not decide for the staff. */
export class MainCategoryChangeBlockedError extends DomainError {
  readonly status = 409 as const;
  constructor() {
    super(
      "Основната категория не може да се промени, докато имате допълнителни участия, които зависят от нея. Свържете се с организаторите",
    );
  }
}

/** The 409 body's `issues`; see {@link MainCategoryChangeAffectsParticipationsError}. */
export interface MainCategoryChangeIssues {
  code: "main_category_change_affects_participations";
  /** Additional participations that need a decision (a subset of `participations`). */
  affectedParticipationIds: string[];
  /** All of the person's participations, the main one first. */
  participations: {
    id: string;
    isMain: boolean;
    categoryId: string | null;
    categoryName: string | null;
    subcategoryId: string | null;
    turnedInAt: Date | null;
    affected: boolean;
  }[];
}

/** The category a registration's main one is changed to must not be one they already hold as additional. */
export function assertNotHeldAsAdditional(
  registration: Registration,
  newMainCategoryId: string,
): void {
  if (
    registration.participations.some(
      (p) => !p.isMain && p.categoryId === newMainCategoryId,
    )
  ) {
    throw new ParticipationRuleError(
      "Участникът вече участва в тази категория като допълнителна. Първо премахнете допълнителното участие",
    );
  }
}

/**
 * The additional participations that would be left without the category they
 * require once the main category becomes `newMainCategoryId` and the ones in
 * `removedIds` are gone. Only requirements that were met before count, so an
 * old gap is not blamed on this edit.
 */
export async function participationsLeftWithoutRequirement(
  registration: Registration,
  change: { newMainCategoryId: string | null; removedIds: ReadonlySet<string> },
  dependencies: { categoryRepository: Pick<CategoryRepository, "get"> },
): Promise<Participation[]> {
  const before = new Set(
    registration.participations.map((p) => p.categoryId).filter(isString),
  );
  const remaining = registration.participations.filter(
    (p) => !p.isMain && !change.removedIds.has(p.id),
  );
  const after = new Set(
    [change.newMainCategoryId, ...remaining.map((p) => p.categoryId)].filter(
      isString,
    ),
  );
  const left: Participation[] = [];
  for (const participation of remaining) {
    if (!participation.categoryId) continue;
    const category = await dependencies.categoryRepository.get(
      participation.categoryId,
    );
    const required = category?.requiresCategoryId;
    if (required && before.has(required) && !after.has(required)) {
      left.push(participation);
    }
  }
  return left;
}

const isString = (value: string | null | undefined): value is string =>
  typeof value === "string";

/** The 409 body for a change that needs decisions. */
export async function mainCategoryChangeIssues(
  registration: Registration,
  affected: Participation[],
  dependencies: { categoryRepository: Pick<CategoryRepository, "get"> },
): Promise<MainCategoryChangeIssues> {
  const affectedIds = new Set(affected.map((p) => p.id));
  const participations: MainCategoryChangeIssues["participations"] = [];
  for (const p of registration.participations) {
    const category = p.categoryId
      ? await dependencies.categoryRepository.get(p.categoryId)
      : null;
    participations.push({
      id: p.id,
      isMain: p.isMain,
      categoryId: p.categoryId,
      categoryName: category?.name ?? null,
      subcategoryId: p.subcategoryId,
      turnedInAt: p.turnedInAt,
      affected: affectedIds.has(p.id),
    });
  }
  return {
    code: "main_category_change_affects_participations",
    affectedParticipationIds: [...affectedIds],
    participations,
  };
}

/** The category the registration's main participation has now. */
export const currentMainCategoryId = (registration: Registration) =>
  mainParticipation(registration).categoryId;
