import {
  useSetCallStatus,
  useSetLogisticsCallStatus,
} from "@/application/accommodation";
import { nextCallStatus, type CallStatus } from "@/core/entities/accommodation";
import { CALL_STATUS_LABELS, CALL_STATUS_TONE } from "./labels";

/**
 * Legacy's round red / yellow / green "СТАТУС НА ОБАЖДАНЕ" toggle. Each click
 * advances not_called → call_again → called → not_called, but the NEXT state
 * is computed here and sent explicitly — the server never cycles (see
 * `useSetCallStatus`).
 *
 * Owns its own mutation instance per cell (same reasoning as
 * `PaymentSelect`), so only the clicked row disables while its write is in
 * flight. `scopeDisabled` renders it disabled, not hidden, for a principal
 * without the write permission. `module` picks whose call it is: the desks'
 * (Accommodation, the default) or Logistics' own.
 */
export function CallStatusToggle({
  eventId,
  registrationId,
  value,
  scopeDisabled,
  module = "accommodation",
}: {
  eventId: string;
  registrationId: string;
  value: CallStatus;
  scopeDisabled?: boolean;
  module?: "accommodation" | "logistics";
}) {
  const desks = useSetCallStatus(eventId);
  const logistics = useSetLogisticsCallStatus(eventId);
  const setCallStatus = module === "logistics" ? logistics : desks;
  const label = CALL_STATUS_LABELS[value];
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={scopeDisabled || setCallStatus.isPending}
      onClick={() =>
        setCallStatus.mutate({ registrationId, callStatus: nextCallStatus(value) })
      }
      className={`h-7 w-7 rounded-full transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 ${CALL_STATUS_TONE[value]}`}
    />
  );
}
