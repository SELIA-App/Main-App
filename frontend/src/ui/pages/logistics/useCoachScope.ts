import { useBuses } from "@/application/accommodation";
import { useMe } from "@/application/me";
import { canManageBuses } from "@/ui/components/accommodation/scopes";

/**
 * Which coaches the bus screens work on. The logistics admin sees every coach
 * and filters by one; an escort sees only the coach they escort (the server
 * scopes the coach list and the participant list), so they get no coach filter
 * and, without a coach, the "not assigned" message instead of a table.
 */
export function useCoachScope(eventId: string) {
  const me = useMe();
  const buses = useBuses(eventId);
  const isEscort = me.isSuccess && !canManageBuses(me.data);
  return {
    buses,
    isEscort,
    notAssigned: isEscort && buses.data !== undefined && buses.data.length === 0,
  };
}

export const NOT_ASSIGNED_MESSAGE =
  "Не сте разпределени в автобус за това събитие";
