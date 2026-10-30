import { DomainError } from "../../core";

export class ScheduleEventNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor() {
    super("Състезанието не е намерено");
  }
}

/** The caller is neither Staff nor a juror, so the Schedule is not theirs to read. */
export class ScheduleAccessDeniedError extends DomainError {
  readonly status = 403 as const;
  constructor() {
    super("Нямате достъп до програмата");
  }
}

export class ScheduleEntryNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor() {
    super("Записът не е намерен");
  }
}

/** The entry changed since the client read it (optimistic locking). */
export class ScheduleEntryConflictError extends DomainError {
  readonly status = 409 as const;
  constructor() {
    super("Записът е променен от друг, отвори го наново");
  }
}

/** A withdrawn entry is read-only until it is restored. */
export class ScheduleEntryWithdrawnError extends DomainError {
  readonly status = 409 as const;
  constructor() {
    super("Записът отпада. Първо го върни, за да го редактираш");
  }
}

/** Restore and purge only make sense for a withdrawn entry. */
export class ScheduleEntryNotWithdrawnError extends DomainError {
  readonly status = 409 as const;
  constructor() {
    super("Записът не е отпаднал");
  }
}

/** Drag-moves are switched off by the timeline lock. */
export class ScheduleTimelineLockedError extends DomainError {
  readonly status = 409 as const;
  constructor() {
    super("Времевата линия е заключена");
  }
}

/** The times, taken together with the stored ones, are not a valid span. */
export class InvalidScheduleTimesError extends DomainError {
  readonly status = 400 as const;
  constructor() {
    super("Краят трябва да е след началото, а начало е нужно, ако има край");
  }
}

export class ScheduleLocationNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor() {
    super("Мястото не е намерено");
  }
}

/** An entry points at a Location that is not one of this Schedule's. */
export class InvalidScheduleLocationError extends DomainError {
  readonly status = 400 as const;
  constructor() {
    super("Мястото не е от тази програма");
  }
}

/** A Location in use cannot be deleted; `usage` is how many entries use it. */
export class ScheduleLocationInUseError extends DomainError {
  readonly status = 409 as const;
  constructor(readonly usage: number) {
    super(`Мястото се използва от ${usage} записа и не може да бъде изтрито`);
  }
}

/** An Owner must be Staff: a user whose Logto roles grant a backoffice permission other than only `scoring:jury`. */
export class ScheduleOwnerNotStaffError extends DomainError {
  readonly status = 400 as const;
  constructor() {
    super("Отговорникът трябва да е от екипа");
  }
}

/**
 * The Portal has no Schedule for this caller: they have no non-cancelled
 * registration for the event, or the Schedule is not visible. One 404 for both
 * so the route does not reveal which.
 */
export class ScheduleNotAvailableError extends DomainError {
  readonly status = 404 as const;
  constructor() {
    super("Програмата не е налична");
  }
}

/** A copy that cannot be made as asked; the message says why. */
export class ScheduleCopyRefusedError extends DomainError {
  readonly status = 400 as const;
  constructor(message: string) {
    super(message);
  }
}
