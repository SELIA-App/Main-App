import { useQuery } from "@tanstack/react-query";
import type { Principal } from "@/core/entities";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

export function useMe(enabled = true) {
  return useQuery({
    queryKey: qk.me,
    queryFn: () => gateways.me.getPrincipal(),
    enabled,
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

export function isAdmin(principal: Principal | undefined): boolean {
  if (!principal) return false;
  return (
    principal.scopes.includes("manage:events") ||
    principal.scopes.includes("manage:registrations")
  );
}

/**
 * Organizer/Admin role only. Narrower than {@link isAdmin}: desk staff also
 * hold `manage:registrations`, but only organizers hold `manage:events`.
 */
export function isOrganizer(principal: Principal | undefined): boolean {
  return principal?.scopes.includes("manage:events") ?? false;
}

/** Jury members (and admins granted the scope) may score participants. */
export function canScore(principal: Principal | undefined): boolean {
  return principal?.scopes.includes("manage:scores") ?? false;
}

/** Submission-desk staff may mark work as handed in without scoring access. */
export function canManageTurnIn(principal: Principal | undefined): boolean {
  return principal?.scopes.includes("manage:turn-in") ?? false;
}

/** Jurors score on the board; organizers review it and correct scores. */
export function canViewScoringBoard(principal: Principal | undefined): boolean {
  return canScore(principal) || isOrganizer(principal);
}

/** Access to either operational surface inside the scoring module. */
export function canAccessScoring(principal: Principal | undefined): boolean {
  return canViewScoringBoard(principal) || canManageTurnIn(principal);
}

/** Permanent event deletion is intentionally separate from normal admin work. */
export function canDeleteEvents(principal: Principal | undefined): boolean {
  return principal?.scopes.includes("delete:events") ?? false;
}
