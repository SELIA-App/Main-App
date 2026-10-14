import { useMemo, useState } from "react";
import {
  useAssignTravelGroup,
  useSplitTravelGroup,
  useUnplaceGroup,
} from "@/application/accommodation";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Label } from "@/ui/components/ui/label";

const NO_HOTEL = "__none__";
const MAIN_GROUP = "__main__";
const NO_HOTEL_LABEL = "Без настаняване";

interface GroupOption {
  id: string;
  name: string;
  /** Event hotel id, `null` when the group is in `Без настаняване`. */
  eventHotelId: string | null;
  hotelName: string;
}

/**
 * `Премести участник` — one person changes group: into another existing
 * group, alone into `Без настаняване`, or back to their main (school) group
 * after a hand move. Group-level moves stay on the group card.
 *
 * `rows` is the whole participants projection: the target groups (and how
 * many people each has) are read off it, so only groups with members appear.
 */
export function MoveParticipantDialog({
  eventId,
  row,
  rows,
  onOpenChange,
}: {
  eventId: string;
  row: OperationalParticipantDto | null;
  rows: OperationalParticipantDto[];
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={row !== null} onOpenChange={onOpenChange}>
      {row ? (
        <MoveForm
          key={row.registration.id}
          eventId={eventId}
          row={row}
          rows={rows}
          onDone={() => onOpenChange(false)}
        />
      ) : null}
    </Dialog>
  );
}

function MoveForm({
  eventId,
  row,
  rows,
  onDone,
}: {
  eventId: string;
  row: OperationalParticipantDto;
  rows: OperationalParticipantDto[];
  onDone: () => void;
}) {
  const assign = useAssignTravelGroup(eventId);
  const split = useSplitTravelGroup(eventId);
  const unplace = useUnplaceGroup(eventId);
  const [destination, setDestination] = useState("");

  const groupId = row.travelGroup?.id ?? null;
  const { groups, groupSize } = useMemo(() => {
    const byId = new Map<string, GroupOption>();
    let size = 0;
    for (const r of rows) {
      if (!r.travelGroup) continue;
      if (r.travelGroup.id === groupId) size += 1;
      if (byId.has(r.travelGroup.id)) continue;
      byId.set(r.travelGroup.id, {
        id: r.travelGroup.id,
        name: r.travelGroup.name,
        eventHotelId: r.hotel?.eventHotelId ?? null,
        hotelName: r.hotel?.name ?? NO_HOTEL_LABEL,
      });
    }
    const list = [...byId.values()]
      .filter((g) => g.id !== groupId)
      // Hotels first, alphabetically; groups without a hotel last.
      .sort(
        (a, b) =>
          Number(a.eventHotelId === null) - Number(b.eventHotelId === null) ||
          a.hotelName.localeCompare(b.hotelName, "bg") ||
          a.name.localeCompare(b.name, "bg"),
      );
    return { groups: list, groupSize: size };
  }, [rows, groupId]);

  const byHotel = useMemo(() => {
    const map = new Map<string, GroupOption[]>();
    for (const g of groups) map.set(g.hotelName, [...(map.get(g.hotelName) ?? []), g]);
    return [...map];
  }, [groups]);

  const currentHotelId = row.hotel?.eventHotelId ?? null;
  const target = groups.find((g) => g.id === destination);
  // The main group's hotel isn't known here, so returning can only say "may";
  // the server keeps the room when the hotel is the same.
  const roomWarning =
    row.room === null
      ? null
      : destination === NO_HOTEL ||
          (target !== undefined && target.eventHotelId !== currentHotelId)
        ? `Стая ${row.room.label} ще бъде освободена.`
        : destination === MAIN_GROUP
          ? `Ако основната група е в друг хотел, стая ${row.room.label} ще бъде освободена.`
          : null;

  const pending = assign.isPending || split.isPending || unplace.isPending;

  const submit = () => {
    const done = { onSuccess: onDone };
    if (destination === MAIN_GROUP) {
      assign.mutate({ registrationId: row.registration.id, travelGroupId: null }, done);
    } else if (destination === NO_HOTEL) {
      if (!groupId) return;
      // Alone in the group: the group itself leaves the hotel.
      if (groupSize <= 1) unplace.mutate({ travelGroupId: groupId }, done);
      else
        split.mutate(
          { travelGroupId: groupId, registrationIds: [row.registration.id], eventHotelId: null },
          done,
        );
    } else if (destination) {
      assign.mutate(
        { registrationId: row.registration.id, travelGroupId: destination },
        done,
      );
    }
  };

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>Премести участник</DialogTitle>
        <DialogDescription>
          <strong>{row.participant?.name ?? "—"}</strong>
          {row.travelGroup ? ` · сега в ${row.travelGroup.name}` : ""}
          {row.hotel ? ` (${row.hotel.name})` : ` (${NO_HOTEL_LABEL})`}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-1">
        <Label htmlFor="move-destination">Къде</Label>
        <select
          id="move-destination"
          className="w-full rounded-md border border-input bg-background px-2 py-2 text-sm"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
        >
          <option value="" disabled>
            Изберете…
          </option>
          {row.travelGroup?.manual ? (
            <option value={MAIN_GROUP}>Обратно в основната група</option>
          ) : null}
          {row.hotel && groupId ? (
            <option value={NO_HOTEL}>{NO_HOTEL_LABEL} (отделно от групата)</option>
          ) : null}
          {byHotel.map(([hotelName, options]) => (
            <optgroup key={hotelName} label={hotelName}>
              {options.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      {roomWarning ? (
        <p className="text-sm font-medium text-destructive">{roomWarning}</p>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Отказ
        </Button>
        <Button type="button" disabled={!destination || pending} onClick={submit}>
          {pending ? "Преместване…" : "Премести"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
