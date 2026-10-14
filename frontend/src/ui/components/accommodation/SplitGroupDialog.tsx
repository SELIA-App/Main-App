import { useState } from "react";
import { useSplitTravelGroup } from "@/application/accommodation";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Label } from "@/ui/components/ui/label";
import { roleLabel } from "./labels";

/** The group being split, with its members and where it's staying. */
export interface SplitTarget {
  travelGroupId: string;
  name: string;
  /** The group's hotel; `null` for a group in `Без настаняване`. */
  eventHotelId: string | null;
  members: OperationalParticipantDto[];
}

const SAME_HOTEL = "__same__";
const NO_HOTEL = "__none__";

/**
 * `Раздели групата` — split some members off into a new subgroup ("<name>
 * (2)"), for a group that divides at the last minute. The subgroup stays in
 * the group's hotel by default; it can go straight to another hotel or to
 * `Без настаняване` instead, and is moved like any group afterwards.
 */
export function SplitGroupDialog({
  eventId,
  target,
  hotels,
  onOpenChange,
}: {
  eventId: string;
  target: SplitTarget | null;
  hotels: { id: string; name: string }[];
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      {target ? (
        // Keyed by group so the selection resets for every group opened.
        <SplitForm
          key={target.travelGroupId}
          eventId={eventId}
          target={target}
          hotels={hotels}
          onDone={() => onOpenChange(false)}
        />
      ) : null}
    </Dialog>
  );
}

function SplitForm({
  eventId,
  target,
  hotels,
  onDone,
}: {
  eventId: string;
  target: SplitTarget;
  hotels: { id: string; name: string }[];
  onDone: () => void;
}) {
  const split = useSplitTravelGroup(eventId);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [destination, setDestination] = useState(SAME_HOTEL);

  const toggle = (id: string, checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });

  const destinationHotelId =
    destination === SAME_HOTEL
      ? target.eventHotelId
      : destination === NO_HOTEL
        ? null
        : destination;
  const roomsToClear =
    destinationHotelId === target.eventHotelId
      ? 0
      : target.members.filter(
          (m) => selected.has(m.registration.id) && m.room !== null,
        ).length;
  // Splitting off everyone would just move the whole group — that's the
  // group's own move menu.
  const canSplit = selected.size > 0 && selected.size < target.members.length;

  const submit = () => {
    split.mutate(
      {
        travelGroupId: target.travelGroupId,
        registrationIds: [...selected],
        eventHotelId: destination === SAME_HOTEL ? undefined : destinationHotelId,
      },
      { onSuccess: onDone },
    );
  };

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>Раздели групата</DialogTitle>
        <DialogDescription>
          Отметнатите участници от <strong>{target.name}</strong> стават нова
          подгрупа, която се мести отделно от останалите.
        </DialogDescription>
      </DialogHeader>

      <ul className="max-h-[50vh] space-y-1 overflow-y-auto rounded-md border border-border p-2">
        {target.members.map((m) => {
          const id = `split-${m.registration.id}`;
          return (
            <li key={m.registration.id} className="flex items-center gap-2 py-0.5">
              <Checkbox
                id={id}
                checked={selected.has(m.registration.id)}
                onCheckedChange={(v) => toggle(m.registration.id, v === true)}
              />
              <Label htmlFor={id} className="flex-1 font-normal">
                <span className="font-medium">{m.participant?.name ?? "—"}</span>
                <span className="text-xs text-muted-foreground">
                  {roleLabel(m.registration.participationRole)}
                  {m.room ? ` · стая ${m.room.label}` : ""}
                </span>
              </Label>
            </li>
          );
        })}
      </ul>

      <div className="space-y-1">
        <Label htmlFor="split-destination">Подгрупата отива в</Label>
        <select
          id="split-destination"
          className="w-full rounded-md border border-input bg-background px-2 py-2 text-sm"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
        >
          <option value={SAME_HOTEL}>Остава на същото място</option>
          {/* Every hotel, the group's own included, so the list always reads
              as the full set; picking the group's hotel is the same as the
              first option. */}
          {hotels.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
          {target.eventHotelId !== null ? (
            <option value={NO_HOTEL}>Без настаняване</option>
          ) : null}
        </select>
      </div>

      {roomsToClear > 0 ? (
        <p className="text-sm font-medium text-destructive">
          {roomsToClear} настанявания в стаи ще бъдат премахнати.
        </p>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Отказ
        </Button>
        <Button type="button" disabled={!canSplit || split.isPending} onClick={submit}>
          {split.isPending ? "Разделяне…" : `Отдели (${selected.size})`}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
