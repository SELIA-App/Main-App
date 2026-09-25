import type { RegistrationStatus } from "@/core/entities";

/** Maps a registration status to the Badge variant that reads it correctly. */
export function registrationStatusBadgeVariant(
  status: RegistrationStatus,
): "success" | "neutral" | "destructive" {
  if (status === "confirmed") return "success";
  if (status === "cancelled_by_participant" || status === "cancelled_by_admin")
    return "destructive";
  return "neutral"; // waitlisted
}
