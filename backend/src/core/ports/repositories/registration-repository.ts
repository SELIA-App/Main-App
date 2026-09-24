import type {
  CreateRegistrationInput,
  Registration,
  RegistrationStatus,
} from "../../entities/registration";
import type { GenericRepository } from "./generic-repository";

export interface RegistrationRepository
  extends GenericRepository<Registration, CreateRegistrationInput> {
  findBySubjectAndEvent(
    logtoSubject: string,
    eventId: string,
  ): Promise<Registration | null>;
  listByEvent(eventId: string): Promise<Registration[]>;
  listBySubject(logtoSubject: string): Promise<Registration[]>;
  updateStatus(
    id: string,
    status: RegistrationStatus,
  ): Promise<Registration | null>;
}
