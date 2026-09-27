import type { RegistrationStatus } from "@/core/entities";

/** Maps a registration status to the Badge variant that reads it correctly. */
export function registrationStatusBadgeVariant(
  status: RegistrationStatus,
): "success" | "yellow" | "destructive-outline" | "destructive" {
  if (status === "confirmed") return "success";
  if (status === "waitlisted") return "yellow";
  if (status === "cancelled_by_participant") return "destructive-outline";
  if (status === "cancelled_by_admin") return "destructive";
  return "yellow";
}
