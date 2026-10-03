import { DomainError } from "../../core";

export class SchoolTypeNotFoundError extends DomainError {
  readonly status = 400 as const;

  constructor() {
    super("The selected school type does not exist");
  }
}

export class SchoolInstidTakenError extends DomainError {
  readonly status = 409 as const;

  constructor() {
    super("Another school already uses this institution code (instid)");
  }
}
