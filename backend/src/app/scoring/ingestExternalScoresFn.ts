import {
  DomainError,
  type CriterionRepository,
  type CategoryRepository,
  type ImportAutomaticScoreRow,
  type IngestScoreItem,
  type IngestScoreSource,
  type ParticipantGroupRepository,
  type RegistrationRepository,
  type ScoreRepository,
  participationIn,
} from "../../core";
import { isActive } from "./scoringUnit";

/** Bad ingest payload (unknown/foreign criterion, non-automatic, unknown group). */
export class IngestValidationError extends DomainError {
  readonly status = 400 as const;
  constructor(message: string) {
    super(message);
  }
}

interface Payload {
  eventId: string;
  /** Stable subject the external scores are written under (the M2M client). */
  systemSubject: string;
  source: IngestScoreSource;
  items: IngestScoreItem[];
}

interface Deps {
  criterionRepository: CriterionRepository;
  registrationRepository: RegistrationRepository;
  participantGroupRepository: ParticipantGroupRepository;
  scoreRepository: ScoreRepository;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Ingest automatic/Moodle scores from an external service. Idempotent: each
 * score is upserted on (registration, criterion, systemSubject), so re-posting
 * overwrites. A group target fans the value out to every member registration.
 */
export async function ingestExternalScoresFn(
  { eventId, systemSubject, source, items }: Payload,
  deps: Deps,
): Promise<{ written: number }> {
  let written = 0;

  for (const item of items) {
    const criterion = await deps.criterionRepository.get(item.criterionId);
    if (!criterion || criterion.eventId !== eventId) {
      throw new IngestValidationError(
        `Критерият ${item.criterionId} не е намерен в това състезание`,
      );
    }
    if (!criterion.isAutomatic) {
      throw new IngestValidationError(
        `Критерият „${criterion.name}“ не е автоматичен`,
      );
    }

    const value =
      item.percentage != null
        ? round2(item.percentage * criterion.maxPoints)
        : (item.value as number);
    if (value < 0 || value > criterion.maxPoints) {
      throw new IngestValidationError(
        `Оценката за „${criterion.name}“ трябва да е между 0 и ${criterion.maxPoints}`,
      );
    }

    // Resolve target registrations (a single registration, or a group's members).
    let targetIds: string[];
    if (item.registrationId) {
      const registration = await deps.registrationRepository.get(
        item.registrationId,
      );
      if (!registration || registration.eventId !== eventId) {
        throw new IngestValidationError(
          `Регистрацията ${item.registrationId} не е намерена в това състезание`,
        );
      }
      // A cancelled registration fails like one that has not turned in.
      // Resolved through the criterion's category: a person has one
      // participation, and so one turn-in, per category.
      if (
        !isActive(registration) ||
        participationIn(registration, criterion.categoryId)?.turnedInAt == null
      ) {
        throw new IngestValidationError(
          `Работата за регистрация ${item.registrationId} все още не е предадена`,
        );
      }
      targetIds = [registration.id];
    } else {
      const group = await deps.participantGroupRepository.findByExternalId(
        eventId,
        item.participantGroupExternalId as string,
      );
      if (!group) {
        throw new IngestValidationError(
          `Групата „${item.participantGroupExternalId}“ не е намерена в това състезание`,
        );
      }
      if (group.categoryId !== criterion.categoryId) {
        throw new IngestValidationError(
          `Групата „${item.participantGroupExternalId}“ не е от категорията на критерий „${criterion.name}“`,
        );
      }
      const members = (
        await deps.registrationRepository.listByEvent(eventId)
      ).filter(
        (r) =>
          isActive(r) &&
          participationIn(r, criterion.categoryId)?.participantGroupId ===
            group.id &&
          participationIn(r, criterion.categoryId)?.turnedInAt != null,
      );
      targetIds = members.map((r) => r.id);
    }

    for (const registrationId of targetIds) {
      await deps.scoreRepository.upsertScore({
        registrationId,
        criterionId: criterion.id,
        jurySubject: systemSubject,
        value,
        isFinished: true,
        source,
      });
      written += 1;
    }
  }

  return { written };
}

interface ImportDeps {
  categoryRepository: CategoryRepository;
  criterionRepository: CriterionRepository;
  registrationRepository: RegistrationRepository;
  scoreRepository: ScoreRepository;
}

/**
 * Imports one automatic criterion from browser-parsed CSV rows. Registration
 * codes are resolved only inside the requested event and criterion category.
 * Rows without an eligible, turned-in registration are warnings, not errors.
 */
export async function importAutomaticScoresFn(
  payload: {
    eventId: string;
    categoryId: string;
    criterionName: string;
    rows: ImportAutomaticScoreRow[];
  },
  deps: ImportDeps,
): Promise<{ written: number; unmatchedIds: string[] }> {
  const category = await deps.categoryRepository.get(payload.categoryId);
  if (!category || category.eventId !== payload.eventId) {
    throw new IngestValidationError(
      `Категорията ${payload.categoryId} не е намерена в това състезание`,
    );
  }
  const criteria = await deps.criterionRepository.listByEventCategory(
    payload.eventId, payload.categoryId
  );
  const criterion = criteria.find(
    (candidate) => candidate.name === payload.criterionName,
  );
  if (!criterion || !criterion.isAutomatic) {
    throw new IngestValidationError(
      `Автоматичният критерий „${payload.criterionName}“ не е намерен в това състезание`,
    );
  }

  const registrations = await deps.registrationRepository.listByEvent(
    payload.eventId,
  );
  const byCode = new Map(
    registrations
      .filter(
        (registration) =>
          participationIn(registration, payload.categoryId)?.turnedInAt != null &&
          (registration.status === "confirmed" ||
            registration.status === "waitlisted"),
      )
      .map((registration) => [registration.code, registration]),
  );

  let written = 0;
  const unmatchedIds: string[] = [];
  for (const row of payload.rows) {
    const registration = byCode.get(row.id);
    if (!registration) {
      unmatchedIds.push(row.id);
      continue;
    }
    if (row.score > criterion.maxPoints) {
      throw new IngestValidationError(
        `Оценката ${row.score} за ${row.id} надвишава максимума ${criterion.maxPoints} за „${criterion.name}“`,
      );
    }
    await deps.scoreRepository.replaceAutomaticScore({
      registrationId: registration.id,
      criterionId: criterion.id,
      jurySubject: "csv-import",
      value: row.score,
      isFinished: true,
      source: "automatic",
    });
    written += 1;
  }

  return { written, unmatchedIds };
}
