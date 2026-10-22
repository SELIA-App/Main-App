import { DomainError, type Principal } from "../../core";

/** An `events:admin` without `system:admin` asked for history across events. */
export class GlobalAuditAccessError extends DomainError {
  readonly status = 403 as const;
  constructor(
    message = "Историята на всички събития изисква право system:admin",
  ) {
    super(message);
  }
}

/**
 * `system:admin` reads the whole trail; `events:admin` only one event's
 * (`eventId` filter required). The route already admitted one of the two.
 */
export function assertAuditAccess(
  principal: Principal,
  eventId: string | undefined,
): void {
  if (principal.scopes.includes("system:admin")) return;
  if (!eventId) throw new GlobalAuditAccessError();
}
