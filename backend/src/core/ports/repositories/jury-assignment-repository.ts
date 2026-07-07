import type {
  CreateJuryAssignmentInput,
  JuryAssignment,
} from "../../entities/scoring/jury-assignment";
import type { GenericRepository } from "./generic-repository";

export interface JuryAssignmentRepository
  extends GenericRepository<JuryAssignment, CreateJuryAssignmentInput> {
  listByEvent(eventId: string): Promise<JuryAssignment[]>;
  listByJury(eventId: string, jurySubject: string): Promise<JuryAssignment[]>;
  /** Every assignment for a jury member across all events (their queue). */
  listBySubject(jurySubject: string): Promise<JuryAssignment[]>;
}
