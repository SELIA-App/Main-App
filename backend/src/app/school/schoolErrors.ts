import { DomainError } from "../../core";

export class SchoolInstidTakenError extends DomainError {
  readonly status = 409 as const;

  constructor() {
    super("Друго училище вече използва този код на институцията (instid)");
  }
}
