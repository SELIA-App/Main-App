import type { NewAccountInput, SignInCredentials } from "../../entities/signInAccount";
import type { TeamCandidate, TeamMember } from "../../entities/team";

export interface TeamGateway {
  /** `GET /events/:eventId/team` (`events:admin`, `schedule:admin` or `logistics:admin`). */
  list(eventId: string): Promise<TeamMember[]>;
  /** `GET /events/:eventId/team/candidates?q=`, `events:admin`. */
  searchCandidates(eventId: string, query: string): Promise<TeamCandidate[]>;
  /** `POST /events/:eventId/team`, `events:admin`; returns the whole team. */
  add(eventId: string, subjects: string[]): Promise<TeamMember[]>;
  /** `POST /events/:eventId/team/accounts`, `events:admin`: a new account, put on the team. */
  createAccount(eventId: string, input: NewAccountInput): Promise<SignInCredentials>;
  /** `DELETE /events/:eventId/team/:subject`, `events:admin`. */
  remove(eventId: string, subject: string): Promise<void>;
}
