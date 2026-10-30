import { useSetAccommodationType } from "@/application/accommodation";
import type { AccommodationType } from "@/core/entities";
import { ACCOMMODATION_KIND_LABELS, AWAITING_PLACEMENT_LABEL } from "./labels";

/**
 * Inline accommodation type on Участници, the twin of `TransportTypeSelect`.
 * Writes `PATCH /registrations/:id`; picking own accommodation also takes the
 * participant out of their room. Under the select: the hotel their travel
 * group is placed in, or `Очаква разпределение` while it is in none. Owns its
 * mutation so only its own row disables while the write is out.
 */
export function AccommodationTypeSelect({
  eventId,
  registrationId,
  value,
  hotel,
  scopeDisabled,
}: {
  eventId: string;
  registrationId: string;
  value: AccommodationType | null;
  hotel: { name: string } | null;
  scopeDisabled?: boolean;
}) {
  const setType = useSetAccommodationType(eventId);
  return (
    <div className="space-y-0.5">
      <select
        className="w-full rounded-md border border-input bg-background px-2 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-60"
        value={value ?? ""}
        disabled={scopeDisabled || setType.isPending}
        onChange={(e) =>
          setType.mutate({
            registrationId,
            accommodationType: (e.target.value || null) as AccommodationType | null,
          })
        }
      >
        <option value="">—</option>
        {(Object.keys(ACCOMMODATION_KIND_LABELS) as AccommodationType[]).map((type) => (
          <option key={type} value={type}>
            {ACCOMMODATION_KIND_LABELS[type]}
          </option>
        ))}
      </select>
      {value === "organized" ? (
        hotel ? (
          <div className="truncate text-xs text-muted-foreground">{hotel.name}</div>
        ) : (
          <div className="text-xs font-medium text-warning">{AWAITING_PLACEMENT_LABEL}</div>
        )
      ) : null}
    </div>
  );
}
