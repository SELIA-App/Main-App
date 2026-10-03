import { DomainError } from "../../core";

export class SchoolInstidTakenError extends DomainError {
  readonly status = 409 as const;

  constructor() {
    super("Another school already uses this institution code (instid)");
  }
}
