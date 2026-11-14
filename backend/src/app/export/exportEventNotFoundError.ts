import { DomainError } from "../../core";

/** The event an export was asked for does not exist. */
export class ExportEventNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Състезанието не е намерено") {
    super(message);
  }
}
