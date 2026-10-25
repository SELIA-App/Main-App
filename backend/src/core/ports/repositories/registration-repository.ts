import type {
  CreateRegistrationInput,
  Registration,
} from "../../entities/registration";
import type { GenericRepository } from "./generic-repository";

export interface RegistrationRepository
  extends GenericRepository<Registration, CreateRegistrationInput> {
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
