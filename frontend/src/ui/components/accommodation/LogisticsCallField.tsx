import { useOperationalParticipants } from "@/application/accommodation";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { CallStatusExplained } from "./CallStatusExplained";
import { CallStatusToggle } from "./CallStatusToggle";

/**
 * Logistics' call toggle in the edit sheet. It saves on its own, apart from the
 * form. The sheet's `row` is a snapshot from when it opened, so the status is
 * read from the list, where the toggle's answer lands.
 */
export function LogisticsCallField({
  eventId,
  row,
  mayWrite,
}: {
  eventId: string;
  row: OperationalParticipantDto;
  mayWrite: boolean;
}) {
  const view = useOperationalParticipants(eventId);
  const current =
    view.data?.participants.find(
      (p) => p.registration.id === row.registration.id,
    ) ?? row;
  const status = current.logistics.logisticsCallStatus;
  const canChange = mayWrite && current.logistics.willAttend;
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border border-border p-3">
      <span className="text-sm font-medium">Обаждане (логистика)</span>
      <CallStatusExplained status={status} canChange={canChange}>
        <CallStatusToggle
          module="logistics"
          eventId={eventId}
          registrationId={row.registration.id}
          value={status}
          scopeDisabled={!canChange}
        />
      </CallStatusExplained>
    </div>
  );
}
