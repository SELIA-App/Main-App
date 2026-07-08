import {
  DomainError,
  type CriterionRepository,
  type IngestScoreItem,
  type IngestScoreSource,
  type ParticipantGroupRepository,
  type RegistrationRepository,
  type ScoreRepository,
} from "../../core";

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
        `Criterion ${item.criterionId} not found in this event`,
      );
    }
    if (!criterion.isAutomatic) {
      throw new IngestValidationError(
        `Criterion "${criterion.name}" is not an automatic criterion`,
      );
    }

    const value =
      item.percentage != null
        ? round2(item.percentage * criterion.maxPoints)
        : (item.value as number);
    if (value < 0 || value > criterion.maxPoints) {
      throw new IngestValidationError(
        `Score for "${criterion.name}" must be between 0 and ${criterion.maxPoints}`,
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
          `Registration ${item.registrationId} not found in this event`,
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
          `Participant group "${item.participantGroupExternalId}" not found in this event`,
        );
      }
      const members = (
        await deps.registrationRepository.listByEvent(eventId)
      ).filter((r) => r.participantGroupId === group.id);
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
