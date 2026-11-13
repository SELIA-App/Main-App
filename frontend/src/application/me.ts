import type { Principal } from "@/core/entities";
import { STAFF_PERMISSIONS } from "@/core/entities/staff-permissions";
import { gateways } from "@/services/container";
import { useQuery } from "@tanstack/react-query";
import { refetchWhenOverdue } from "./polling";
import { qk } from "./queryKeys";

export function useMe(enabled = true) {
  return useQuery({
    queryKey: qk.me,
    queryFn: () => gateways.me.getPrincipal(),
    enabled,
  });
}

/**
 * The Portal Schedule of an event: null while it is not announced (or the
 * caller has no registration for the event). Refetched every 30 s when `live`, so marks and changes
 * arrive while the page is open.
 */
export function usePortalSchedule(
  eventId: string | undefined,
  { enabled = true, live = false }: { enabled?: boolean; live?: boolean } = {},
) {
  const refetchInterval = live ? 30_000 : false;
  return useQuery({
    queryKey: qk.portalSchedule(eventId ?? ""),
    queryFn: () => gateways.me.getPortalSchedule(eventId!),
    enabled: Boolean(eventId) && enabled,
    refetchInterval,
    refetchOnWindowFocus:
      refetchInterval && refetchWhenOverdue(refetchInterval),
    retry: false,
  });
}

/** Logto profile (name/email/phone). Optional — degrades if unavailable. */
export function useMyProfile(enabled = true) {
  return useQuery({
    queryKey: qk.myProfile,
    queryFn: () => gateways.me.getProfile(),
    enabled,
    retry: false,
  });
}

/** The caller's 5-digit participant code (null before the first registration). */
export function useMyParticipantCode(enabled = true) {
  return useQuery({
    queryKey: qk.myParticipantCode,
    queryFn: () => gateways.me.getParticipantCode(),
    enabled,
  });
}

const has = (principal: Principal | undefined, permission: string): boolean =>
  principal?.scopes.includes(permission) ?? false;

/** The Events module: `events:admin`, or `events:delete` on its own. */
export function canAccessEvents(principal: Principal | undefined): boolean {
  return isOrganizer(principal) || canDeleteEvents(principal);
}

/** `events:admin`: creates and runs every event. */
export function isOrganizer(principal: Principal | undefined): boolean {
  return has(principal, "events:admin");
}

/** `system:admin`: schools, event types, the hotel catalog, empty accounts. */
export function canAdministerSystem(principal: Principal | undefined): boolean {
  return has(principal, "system:admin");
}

/** `scoring:admin`: configures scoring and corrects jurors' scores. */
export function isScoringAdmin(principal: Principal | undefined): boolean {
  return has(principal, "scoring:admin");
}

/** `scoring:coordinator`: every category read-only, groups, turned-in work. */
export function isScoringCoordinator(
  principal: Principal | undefined,
): boolean {
  return has(principal, "scoring:coordinator");
}

/** Admins and coordinators watch every category and juror live. */
export function canWatchAllScoring(principal: Principal | undefined): boolean {
  return isScoringAdmin(principal) || isScoringCoordinator(principal);
}

/** Participant groups: coordinators and scoring admins. */
export function canManageGroups(principal: Principal | undefined): boolean {
  return canWatchAllScoring(principal);
}

/** The certificates page: its own permission, or a scoring admin. */
export function canManageCertificates(
  principal: Principal | undefined,
): boolean {
  return has(principal, "scoring:certificates") || isScoringAdmin(principal);
}

/** Jury members score participants of their assigned categories. */
export function canScore(principal: Principal | undefined): boolean {
  return has(principal, "scoring:jury");
}

/** The turn-in desk, coordinators and scoring admins mark work as handed in. */
export function canManageTurnIn(principal: Principal | undefined): boolean {
  return (
    has(principal, "scoring:turn-in") ||
    has(principal, "scoring:coordinator") ||
    isScoringAdmin(principal)
  );
}

/** Jurors score on the board; coordinators and scoring admins review it. */
export function canViewScoringBoard(principal: Principal | undefined): boolean {
  return (
    canScore(principal) ||
    has(principal, "scoring:coordinator") ||
    isScoringAdmin(principal)
  );
}

/** Access to any page inside the scoring module. */
export function canAccessScoring(principal: Principal | undefined): boolean {
  return (
    canViewScoringBoard(principal) ||
    canManageTurnIn(principal) ||
    canManageCertificates(principal)
  );
}

/** Permanent event deletion is intentionally separate from normal admin work. */
export function canDeleteEvents(principal: Principal | undefined): boolean {
  return has(principal, "events:delete");
}

/**
 * Permissions that make a person Staff (every backoffice permission); mirrors
 * `STAFF_PERMISSIONS` in `backend/src/core/permissions.ts`.
 */
const STAFF_SCOPES: readonly string[] = STAFF_PERMISSIONS;

/** Staff: any backoffice permission other than only `scoring:jury`. */
export function isStaff(principal: Principal | undefined): boolean {
  return (
    principal?.scopes.some(
      (scope) => scope !== "scoring:jury" && STAFF_SCOPES.includes(scope),
    ) ?? false
  );
}

/** A juror: `scoring:jury` and nothing that makes them Staff. */
export function isJuror(principal: Principal | undefined): boolean {
  return has(principal, "scoring:jury") && !isStaff(principal);
}

/** The Schedule module: Staff read it, jurors see their filtered view. */
export function canAccessSchedule(principal: Principal | undefined): boolean {
  return isStaff(principal) || isJuror(principal);
}

/** `schedule:admin`: edits entries, Locations and settings. */
export function canEditSchedule(principal: Principal | undefined): boolean {
  return has(principal, "schedule:admin");
}

/**
 * Adding and removing a person's additional participations: scoring admins,
 * coordinators and event admins.
 */
export function canManageParticipations(
  principal: Principal | undefined,
): boolean {
  return (
    isScoringAdmin(principal) ||
    isScoringCoordinator(principal) ||
    isOrganizer(principal)
  );
}

/** Adding one is also for the Registry; removing it deletes scores, so it is not. */
export function canAddParticipations(
  principal: Principal | undefined,
): boolean {
  return (
    canManageParticipations(principal) ||
    has(principal, "accommodation:arrivals") ||
    has(principal, "accommodation:admin")
  );
}
