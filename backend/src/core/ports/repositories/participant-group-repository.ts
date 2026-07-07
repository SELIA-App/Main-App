import type {
  CreateParticipantGroupInput,
  ParticipantGroup,
} from "../../entities/scoring/participant-group";
import type { GenericRepository } from "./generic-repository";

export interface ParticipantGroupRepository
  extends GenericRepository<ParticipantGroup, CreateParticipantGroupInput> {
  listByEventCategory(
    eventId: string,
    categoryId: string,
  ): Promise<ParticipantGroup[]>;
  /** Find a group by its external id within an event (for idempotent imports). */
  findByExternalId(
    eventId: string,
    externalId: string,
  ): Promise<ParticipantGroup | null>;
}
