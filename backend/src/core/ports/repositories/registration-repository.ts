import type {
  CreateRegistrationInput,
  Registration,
  RegistrationData,
} from "../../entities/registration";
import type { GenericRepository } from "./generic-repository";

/**
 * Every read returns registrations with their `participations` loaded (main
 * first), except reads that name `columns`, which stay light. The fields that
 * live on the main participation (`categoryId`, `subcategoryId`,
 * `participantGroupId`, `turnedInAt`, `certificateWritten`) are not
 * registration fields: they cannot be used in constraints or updates here, use
 * the `ParticipationRepository`.
 */
export interface RegistrationRepository
  extends Omit<
    GenericRepository<Registration, CreateRegistrationInput>,
    "update"
  > {
  /**
   * Creates the registration and its main participation atomically, inside or
   * outside a unit of work.
   */
  create(data: CreateRegistrationInput): Promise<Registration>;
  /** Stamps it as changed, when what changed has no row left to say so. */
  touch(id: string): Promise<void>;
  update(
    id: string,
    data: Partial<RegistrationData>,
  ): Promise<Registration | null>;
  /** Current active registration, or null if the participant has none. */
  findBySubjectAndEvent(
    logtoSubject: string,
    eventId: string,
  ): Promise<Registration | null>;
  /** Historical admin cancellation, which permanently blocks re-registration. */
  findAdminCancelledBySubjectAndEvent(
    logtoSubject: string,
    eventId: string,
  ): Promise<Registration | null>;
  listByEvent(eventId: string): Promise<Registration[]>;
  /** Number of the event's registrations with status `confirmed` (all roles). */
  countConfirmedByEvent(eventId: string): Promise<number>;
  listBySubject(logtoSubject: string): Promise<Registration[]>;
  /** Distinct Logto subjects referenced by participant or guardian registrations, regardless of status. */
  listSubjectsWithRegistrations(): Promise<string[]>;
  /** Cancel a registration as part of a substitution, embedding snapshot metadata. */
  cancelWithSubstitutionMetadata(
    id: string,
    data: {
      cancellationReason: string;
      cancelledAt: Date;
      cancelledBySubject: string;
    },
  ): Promise<Registration | null>;
}
