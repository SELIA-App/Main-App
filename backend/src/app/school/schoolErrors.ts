import { DomainError } from "../../core";

export class SchoolTypeNotFoundError extends DomainError {
  readonly status = 400 as const;

  constructor() {
    super("The selected school type does not exist");
  }
}
