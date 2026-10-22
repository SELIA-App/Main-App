import { useSetTransportationType } from "@/application/accommodation";
import type { TransportationType } from "@/core/entities";
import { TRANSPORT_LABELS } from "./labels";

/**
 * Inline transport type on Участници (legacy). Writes
 * `PATCH /registrations/:id`; picking own transport also takes the
 * participant off their coach. Owns its mutation so only its own row
 * disables while the write is out; `scopeDisabled` renders it read-only for a
 * principal without a desk permission.
 */
export function TransportTypeSelect({
  eventId,
  registrationId,
  value,
  scopeDisabled,
}: {
  eventId: string;
  registrationId: string;
  value: TransportationType | null;
  scopeDisabled?: boolean;
}) {
  const setType = useSetTransportationType(eventId);
  return (
    <select
      className="w-full rounded-md border border-input bg-background px-2 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-60"
      value={value ?? ""}
      disabled={scopeDisabled || setType.isPending}
      onChange={(e) =>
        setType.mutate({
          registrationId,
          transportationType: (e.target.value || null) as TransportationType | null,
        })
      }
    >
      <option value="">—</option>
      {(Object.keys(TRANSPORT_LABELS) as TransportationType[]).map((type) => (
        <option key={type} value={type}>
          {TRANSPORT_LABELS[type]}
        </option>
      ))}
    </select>
  );
}
