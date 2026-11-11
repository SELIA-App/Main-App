/**
 * Framework-agnostic domain errors. Use cases throw these; the HTTP layer's
 * single error handler (`app.onError`) maps any {@link DomainError} to its
 * `status` and the standard `{ message }` envelope — so route handlers never
 * need per-route try/catch to translate them.
 */

/** The HTTP statuses a domain error can carry. */
export type DomainErrorStatus = 400 | 401 | 403 | 404 | 409 | 422 | 502 | 503;

/**
 * Base class for expected, caller-facing failures (validation, conflicts,
 * missing resources, authorization). Each subclass fixes the HTTP `status` it
 * maps to. Unexpected/programming errors should NOT extend this — they surface
 * as 500s.
 */
export abstract class DomainError extends Error {
  abstract readonly status: DomainErrorStatus;
  /** Optional structured detail surfaced alongside `message` (e.g. Zod issues). */
  readonly issues?: unknown;

  constructor(message: string) {
    super(message);
    // Name each instance after its concrete subclass (for logs/serialization).
    this.name = new.target.name;
  }
}

/** Type guard for the HTTP error handler. */
export function isDomainError(error: unknown): error is DomainError {
  return error instanceof DomainError;
}

/** The e-mail or phone typed for a participant lookup or a new account is unusable. */
export class InvalidDirectoryInputError extends DomainError {
  readonly status = 400 as const;
}

/** The e-mail and the phone typed at the desk belong to two different accounts. */
export class DirectoryIdentifierConflictError extends DomainError {
  readonly status = 409 as const;
  constructor(message = "Имейлът и телефонът принадлежат на различни профили") {
    super(message);
  }
}

/**
 * A unique-constraint violation surfaced by the persistence adapter (Postgres
 * `23505`). Translated at the storage boundary so inner layers can react to a
 * lost check-then-write race without knowing about driver error codes. Maps to
 * 409. `constraint` is the violated index name, when the driver reports it.
 */
export class UniqueConstraintError extends DomainError {
  readonly status = 409 as const;

  constructor(
    readonly constraint?: string,
    message = "Записът вече съществува",
  ) {
    super(message);
  }
}

/** A criterion name is already used in the category + age group (any phase). */
export class CriterionNameTakenError extends DomainError {
  readonly status = 409 as const;

  constructor(
    message = "Вече има критерий с това име в тази категория и възрастова група",
  ) {
    super(message);
  }
}

export class InvalidSubstitutionError extends DomainError {
  readonly status = 400 as const;
}

/** The Logto notification log (webhooks-handler) is not configured in this environment. */
export class LogtoNotificationsNotConfiguredError extends DomainError {
  readonly status = 503 as const;
  constructor(message = "Известията от Logto не са настроени") {
    super(message);
  }
}

/** The Logto notification log (webhooks-handler) is unreachable or answered unexpectedly. */
export class LogtoNotificationsUnavailableError extends DomainError {
  readonly status = 502 as const;
  constructor(message = "Известията от Logto не могат да бъдат заредени") {
    super(message);
  }
}
