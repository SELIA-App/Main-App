import type { NewAccountInput, SignInCredentials } from "../../entities/signInAccount";
import type { RoleChange } from "../../entities/account-roles";
import type { GrantableRole, TeamCandidate, TeamMember } from "../../entities/team";

export interface TeamGateway {
  /** `GET /events/:eventId/team` (`events:admin`, `schedule:admin` or `logistics:admin`). */
  list(eventId: string): Promise<TeamMember[]>;
  /** `GET /events/:eventId/team/candidates?q=`, `events:admin`. */
  searchCandidates(eventId: string, query: string): Promise<TeamCandidate[]>;
  /** `POST /events/:eventId/team`, `events:admin`; returns the whole team. */
  add(eventId: string, subjects: string[]): Promise<TeamMember[]>;
  /** `POST /events/:eventId/team/accounts`, `events:admin`: a new account, put on the team. */
  createAccount(eventId: string, input: NewAccountInput): Promise<SignInCredentials>;
  /** `GET /events/:eventId/team/roles`, `events:admin`: our roles, which the caller may give. */
  listRoles(eventId: string): Promise<GrantableRole[]>;
  /** `PATCH /events/:eventId/team/:subject/roles`, `events:admin`; returns the whole team. */
  changeRoles(eventId: string, subject: string, change: RoleChange): Promise<TeamMember[]>;
  /** `DELETE /events/:eventId/team/:subject`, `events:admin`. */
  remove(eventId: string, subject: string): Promise<void>;
}
