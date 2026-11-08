import type {
  Participation,
  ParticipationFields,
} from "../../entities/participation";
import type { GenericRepository } from "./generic-repository";

export interface CreateParticipationInput extends ParticipationFields {
  registrationId: string;
  isMain: boolean;
}

export interface ParticipationRepository
  extends GenericRepository<Participation, CreateParticipationInput> {
  /**
   * The participations of these registrations, each registration's main one
   * first (then oldest first). Batched, so a whole event is one round trip per
   * chunk, not one per registration.
   */
  listByRegistrationIds(registrationIds: string[]): Promise<Participation[]>;
  /**
   * Set fields on a registration's main participation (bumping its
   * `updatedAt`). Null when the registration has no main participation.
   */
  updateMain(
    registrationId: string,
    fields: ParticipationFields,
  ): Promise<Participation | null>;
}
