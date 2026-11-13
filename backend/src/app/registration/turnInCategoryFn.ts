import {
  DomainError,
  participationIn,
  type CategoryRepository,
  type Participation,
  type ParticipationRepository,
  type ParticipantLogisticsRepository,
  type Registration,
  type RegistrationRepository,
  type SubcategoryRepository,
} from "../../core";
import { isActive } from "../scoring/scoringUnit";

/** The category (or the age group) is not one of the event's. */
export class TurnInCategoryNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Категорията или възрастовата група не е намерена") {
    super(message);
  }
}

/** A group category is turned in whole: its groups may span age groups. */
export class GroupCategoryAgeGroupError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Групова категория се отбелязва като предадена само цялата, не по възрастови групи.",
  ) {
    super(message);
  }
}

/** Something in the chosen category or age group is turned in already. */
export class CategoryAlreadyTurnedInError extends DomainError {
  readonly status = 409 as const;
  constructor(count: number) {
    super(
      `Вече има предадени работи (${count}), затова категорията не може да се отбележи наведнъж. Отбележете останалите от „Предадени работи“.`,
    );
  }
}

/** No one who came is left to turn in. */
export class NothingToTurnInError extends DomainError {
  readonly status = 409 as const;
  constructor(message = "Няма дошли участници за отбелязване.") {
    super(message);
  }
}

/** The confirmation was for a different number than there is now. */
export class TurnInCountChangedError extends DomainError {
  readonly status = 409 as const;
  constructor(expected: number, actual: number) {
    super(
      `Броят се промени: потвърдихте ${expected}, а сега са ${actual}. Отворете прозореца отново.`,
    );
  }
}

interface Dependencies {
  categoryRepository: Pick<CategoryRepository, "get">;
  subcategoryRepository: Pick<SubcategoryRepository, "get">;
  registrationRepository: Pick<RegistrationRepository, "listByEvent">;
  participationRepository: Pick<ParticipationRepository, "update">;
  participantLogisticsRepository: Pick<ParticipantLogisticsRepository, "listByEvent">;
}

interface Payload {
  eventId: string;
  categoryId: string;
  /** One age group; null: the whole category (always so for a group category). */
  subcategoryId: string | null;
  /** How many people the confirmation said would be turned in. */
  count: number;
  /** Logto subject of whoever records it; stored with each turn-in. */
  actorSubject: string;
}

/**
 * Turns in, in one step, everyone who came in a category (or one of its age
 * groups) where nothing is turned in yet. Only those the Registry has marked
 * as arrived, and never someone marked „Няма да дойде“; in a group category
 * each group whose members all came, and no one without a group. All or
 * nothing: refused if anything in it is turned in already, or if the number
 * differs from the one confirmed. Run it in a serializable unit of work.
 */
export async function turnInCategoryFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<{ turnedIn: number; registrationIds: string[] }> {
  const category = await dependencies.categoryRepository.get(payload.categoryId);
  if (!category || category.eventId !== payload.eventId) {
    throw new TurnInCategoryNotFoundError();
  }
  if (payload.subcategoryId) {
    if (category.isGroup) throw new GroupCategoryAgeGroupError();
    const subcategory = await dependencies.subcategoryRepository.get(
      payload.subcategoryId,
    );
    if (!subcategory || subcategory.categoryId !== category.id) {
      throw new TurnInCategoryNotFoundError();
    }
  }

  const inScope: { registration: Registration; participation: Participation }[] = [];
  for (const registration of await dependencies.registrationRepository.listByEvent(
    payload.eventId,
  )) {
    if (!isActive(registration)) continue;
    const participation = participationIn(registration, category.id);
    if (!participation) continue;
    if (payload.subcategoryId && participation.subcategoryId !== payload.subcategoryId) {
      continue;
    }
    inScope.push({ registration, participation });
  }

  const alreadyIn = inScope.filter((entry) => entry.participation.turnedInAt).length;
  if (alreadyIn > 0) throw new CategoryAlreadyTurnedInError(alreadyIn);

  const logistics = new Map(
    (
      await dependencies.participantLogisticsRepository.listByEvent(payload.eventId)
    ).map((state) => [state.registrationId, state]),
  );
  const came = (registration: Registration) => {
    const state = logistics.get(registration.id);
    return Boolean(state?.arrivedAt) && state?.willAttend !== false;
  };

  let chosen: typeof inScope;
  if (category.isGroup) {
    const groups = new Map<string, typeof inScope>();
    for (const entry of inScope) {
      const groupId = entry.participation.participantGroupId;
      if (!groupId) continue;
      groups.set(groupId, [...(groups.get(groupId) ?? []), entry]);
    }
    chosen = [...groups.values()]
      .filter((members) => members.every((member) => came(member.registration)))
      .flat();
  } else {
    chosen = inScope.filter((entry) => came(entry.registration));
  }

  if (chosen.length === 0) throw new NothingToTurnInError();
  if (chosen.length !== payload.count) {
    throw new TurnInCountChangedError(payload.count, chosen.length);
  }

  const turnedInAt = new Date();
  for (const { participation } of chosen) {
    await dependencies.participationRepository.update(participation.id, {
      turnedInAt,
      turnedInBySubject: payload.actorSubject,
    });
  }
  return {
    turnedIn: chosen.length,
    registrationIds: chosen.map((entry) => entry.registration.id),
  };
}
