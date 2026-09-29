import type { EmptyAccountDto } from "../../entities";

export interface EmptyAccountsGateway {
  listEmpty(): Promise<EmptyAccountDto[]>;
}
