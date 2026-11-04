import type { AccountNames, RoleChange, RoleHolder } from "../../entities/account-roles";
import type { NewAccountInput, SignInCredentials } from "../../entities/signInAccount";
import type { GrantableRole } from "../../entities/team";

/** „Потребители с роли“ (`system:admin`). */
export interface RoleAccountsGateway {
  /** `GET /accounts/with-roles`. */
  list(): Promise<RoleHolder[]>;
  /** `GET /accounts/roles`: every role of ours, all grantable. */
  listRoles(): Promise<GrantableRole[]>;
  /** `GET /accounts/search?q=`: any accounts, with their roles. */
  search(query: string): Promise<RoleHolder[]>;
  /** `POST /accounts`: a new account with no role. */
  create(input: NewAccountInput): Promise<SignInCredentials>;
  /** `PATCH /accounts/:subject/names`. */
  rename(subject: string, names: AccountNames): Promise<RoleHolder>;
  /** `PATCH /accounts/:subject/roles`. */
  changeRoles(subject: string, change: RoleChange): Promise<RoleHolder>;
}
