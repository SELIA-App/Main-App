import {
  DomainError,
  mainParticipation,
  participationIn,
  type Category,
  type CriterionRepository,
  type CategoryRepository,
  type CreateParticipantGroupInput,
  type ParticipantGroup,
  type ParticipantGroupRepository,
  type ParticipationFields,
  type ParticipationRepository,
  type Registration,
  type ParticipantLogisticsRepository,
  type RegistrationRepository,
  type ScoreRepository,
} from "../../core";
import { NotComingLockedError } from "../accommodation/logisticsFns";
import { isActive } from "./scoringUnit";

export class GroupHasMembersError extends DomainError {
  readonly status = 409 as const;

  constructor(
    message = "Групата има регистрирани участници и не може да бъде изтрита",
  ) {
    super(message);
  }
}

/** A group with the registrations that belong to it. */
export type ParticipantGroupWithMembers = ParticipantGroup & {
  registrationIds: string[];
};

/**
 * The category's groups, each with its members' registration ids — the
 * participant list's Admin group (the only other place membership shows) is
 * `events:admin` only, so the coordinator reads membership from here.
 */
export async function listParticipantGroupsFn(
  payload: { eventId: string; categoryId: string },
  {
    participantGroupRepository,
    registrationRepository,
  }: {
    participantGroupRepository: ParticipantGroupRepository;
    registrationRepository: RegistrationRepository;
  },
): Promise<ParticipantGroupWithMembers[]> {
  const groups = await participantGroupRepository.listByEventCategory(
    payload.eventId,
    payload.categoryId,
  );
  const registrations = await registrationRepository.listByEvent(
    payload.eventId,
  );
  return groups.map((group) => ({
    ...group,
    registrationIds: registrations
      .filter(
        (r) =>
          participationIn(r, payload.categoryId)?.participantGroupId ===
          group.id,
      )
      .map((r) => r.id),
  }));
}

/** Who changes groups, and when: see {@link assertMayChangeGroups}. */
export interface GroupEditor {
  /** `scoring:admin`: may change groups after the forming deadline too. */
  isAdmin: boolean;
  now: Date;
}

/** After the category's forming deadline only the scoring admin changes groups. */
export class GroupFormingClosedError extends DomainError {
  readonly status = 403 as const;
  constructor(
    message = "Срокът за промяна на групите е изтекъл. Вече само Админ оценяване може да ги променя.",
  ) {
    super(message);
  }
}

/** Before the deadline a group that has turned in keeps its members. */
export class GroupTurnedInError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Групата вече е предала работа, затова съставът ѝ не може да се променя.",
  ) {
    super(message);
  }
}

export class GroupFullError extends DomainError {
  readonly status = 409 as const;
  constructor(max: number) {
    super(`Групата вече има най-много позволените ${max} членове.`);
  }
}

/** A group belongs to one category: its members are of that category. */
export class GroupCategoryMismatchError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Участникът е от друга категория и не може да влезе в тази група.",
  ) {
    super(message);
  }
}

export class ParticipantGroupNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Групата не е намерена") {
    super(message);
  }
}

const closed = (category: Category | null, editor: GroupEditor) =>
  category?.groupFormingDeadline != null &&
  editor.now.getTime() > new Date(category.groupFormingDeadline).getTime();

/**
 * Before the category's deadline the scoring admin and the coordinator change
 * groups; after it, the scoring admin only (403 otherwise). Returns whether the
 * deadline has passed.
 */
function assertMayChangeGroups(
  category: Category | null,
  editor: GroupEditor,
): boolean {
  const isClosed = closed(category, editor);
  if (isClosed && !editor.isAdmin) throw new GroupFormingClosedError();
  return isClosed;
}

export async function createParticipantGroupFn(
  input: CreateParticipantGroupInput,
  editor: GroupEditor,
  {
    participantGroupRepository,
    categoryRepository,
  }: {
    participantGroupRepository: ParticipantGroupRepository;
    categoryRepository: Pick<CategoryRepository, "get">;
  },
): Promise<ParticipantGroup> {
  assertMayChangeGroups(await categoryRepository.get(input.categoryId), editor);
  return participantGroupRepository.create(input);
}

export async function deleteParticipantGroupFn(
  payload: { id: string },
  editor: GroupEditor,
  {
    participantGroupRepository,
    participationRepository,
    categoryRepository,
  }: {
    participantGroupRepository: ParticipantGroupRepository;
    participationRepository: Pick<ParticipationRepository, "getAll">;
    categoryRepository: Pick<CategoryRepository, "get">;
  },
): Promise<void> {
  const group = await participantGroupRepository.get(payload.id);
  if (!group) throw new ParticipantGroupNotFoundError();
  assertMayChangeGroups(await categoryRepository.get(group.categoryId), editor);
  const members = await participationRepository.getAll({
    constraints: [{ field: "participantGroupId", operator: "eq", value: payload.id }],
  });
  if (members.length > 0) {
    throw new GroupHasMembersError();
  }
  await participantGroupRepository.delete(payload.id);
}

interface AssignDeps {
  registrationRepository: Pick<RegistrationRepository, "get" | "listByEvent">;
  participationRepository: Pick<ParticipationRepository, "update">;
  participantGroupRepository: Pick<ParticipantGroupRepository, "get">;
  categoryRepository: Pick<CategoryRepository, "get">;
  criterionRepository: Pick<CriterionRepository, "listByEventCategory">;
  scoreRepository: Pick<ScoreRepository, "listByRegistration" | "upsertScore" | "delete">;
  participantLogisticsRepository: Pick<
    ParticipantLogisticsRepository,
    "findByRegistration"
  >;
}

/**
 * Set (or clear, with null) a registration's group in one category: the
 * group's own category selects the participation, so a person can be in a
 * different group in each category (at most one per category). Someone with no
 * participation in the group's category is refused. Someone marked „Няма да
 * дойде“ is not put into a group, nor anyone into a full one. Before the
 * forming deadline a group that has turned in keeps its members; after it only
 * the scoring admin changes groups, any group. In a group category the scores
 * follow membership (ADR 0013), for that category's criteria only: a member who
 * leaves loses their copy of the group's scores and its turn-in, one who joins
 * gets both. Read, then write: run it in a serializable unit of work.
 * Clearing names the category in `categoryId`; absent means the main one.
 */
export async function assignRegistrationToGroupFn(
  payload: {
    registrationId: string;
    participantGroupId: string | null;
    categoryId?: string;
  },
  editor: GroupEditor,
  deps: AssignDeps,
): Promise<Registration | null> {
  const registration = await deps.registrationRepository.get(payload.registrationId);
  if (!registration) return null;
  const to = payload.participantGroupId;
  const target = to ? await deps.participantGroupRepository.get(to) : null;
  if (to && !target) throw new ParticipantGroupNotFoundError();
  if (
    target &&
    (target.eventId !== registration.eventId ||
      (payload.categoryId && payload.categoryId !== target.categoryId))
  ) {
    throw new GroupCategoryMismatchError();
  }
  const categoryId =
    target?.categoryId ??
    payload.categoryId ??
    mainParticipation(registration).categoryId;
  const own = participationIn(registration, categoryId);
  if (!own || !categoryId) {
    throw new GroupCategoryMismatchError(
      "Участникът не участва в категорията на групата. Първо го добавете към нея.",
    );
  }
  const from = own.participantGroupId ?? null;
  if (from === to) return registration;

  const category = await deps.categoryRepository.get(categoryId);
  const isClosed = assertMayChangeGroups(category, editor);

  const all = await deps.registrationRepository.listByEvent(registration.eventId);
  const membersOf = (groupId: string) =>
    all.filter(
      (r) =>
        participationIn(r, categoryId)?.participantGroupId === groupId &&
        r.id !== registration.id &&
        isActive(r),
    );
  const turnedIn = (groupId: string | null) =>
    groupId !== null &&
    all.some(
      (r) =>
        isActive(r) &&
        participationIn(r, categoryId)?.participantGroupId === groupId &&
        participationIn(r, categoryId)?.turnedInAt != null,
    );
  if (!isClosed && (turnedIn(from) || turnedIn(to))) {
    throw new GroupTurnedInError();
  }

  if (target) {
    const state = await deps.participantLogisticsRepository.findByRegistration(
      registration.id,
    );
    if (state?.willAttend === false) {
      throw new NotComingLockedError(
        "Участникът е отбелязан „Няма да дойде“ и не може да се слага в група.",
      );
    }
    const max = category?.maxGroupSize ?? null;
    if (max !== null && membersOf(target.id).length >= max) {
      throw new GroupFullError(max);
    }
  }

  const changes: ParticipationFields = { participantGroupId: to };
  if (category?.isGroup) {
    // The scores and the turn-in belong to the group, not the member, and only
    // to this category: the person's scores elsewhere stay.
    const criterionIds = new Set(
      (
        await deps.criterionRepository.listByEventCategory(
          registration.eventId,
          categoryId,
        )
      ).map((criterion) => criterion.id),
    );
    for (const score of await deps.scoreRepository.listByRegistration(registration.id)) {
      if (criterionIds.has(score.criterionId)) {
        await deps.scoreRepository.delete(score.id);
      }
    }
    const peer = target ? membersOf(target.id)[0] : undefined;
    const peerParticipation = peer ? participationIn(peer, categoryId) : undefined;
    changes.turnedInAt = peerParticipation?.turnedInAt ?? null;
    changes.turnedInBySubject = peerParticipation?.turnedInBySubject ?? null;
    if (peer) {
      for (const score of await deps.scoreRepository.listByRegistration(peer.id)) {
        if (!criterionIds.has(score.criterionId)) continue;
        await deps.scoreRepository.upsertScore({
          registrationId: registration.id,
          criterionId: score.criterionId,
          jurySubject: score.jurySubject,
          value: score.value,
          isFinished: score.isFinished,
          source: score.source,
        });
      }
    }
  }
  await deps.participationRepository.update(own.id, changes);
  return deps.registrationRepository.get(registration.id);
}
