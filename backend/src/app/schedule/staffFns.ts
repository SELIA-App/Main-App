import { STAFF_MAKING_PERMISSIONS, type ParticipantDirectory } from "../../core";
import type { ScheduleStaff } from "../../core";

/** Owner names by subject, from the Staff list (a subject not in it has no entry). */
export async function staffNameMap(
  participantDirectory: StaffDirectory,
): Promise<Map<string, string | null>> {
  const staff = await listScheduleStaffFn({ participantDirectory });
  return new Map(staff.map((member) => [member.subject, member.name]));
}

/** The directory lookup the Staff list and the Owner check need. */
export type StaffDirectory = Pick<ParticipantDirectory, "listByAnyScope">;

/**
 * Staff, the people an entry's Owner can be: every user who holds a backoffice
 * permission other than only `scoring:jury` (the same rule as `isStaff`). Sorted
 * by name like the judge list.
 */
export async function listScheduleStaffFn(payload: {
  participantDirectory: StaffDirectory;
}): Promise<ScheduleStaff[]> {
  const users = await payload.participantDirectory.listByAnyScope(
    STAFF_MAKING_PERMISSIONS,
  );
  return users
    .map((u) => ({
      subject: u.id,
      name: u.name,
      email: u.email,
      username: u.username,
    }))
    .sort((a, b) =>
      (a.name ?? a.username ?? a.subject).localeCompare(
        b.name ?? b.username ?? b.subject,
      ),
    );
}
