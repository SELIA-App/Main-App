import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PatchParticipantProfileFields, Principal } from "@/core/entities";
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

export function useUpdateMyProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fields: PatchParticipantProfileFields) =>
      gateways.me.patchFields(fields),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.myProfile }),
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

/** Permanent event deletion is intentionally separate from normal admin work. */
export function canDeleteEvents(principal: Principal | undefined): boolean {
  return principal?.scopes.includes("delete:events") ?? false;
}
