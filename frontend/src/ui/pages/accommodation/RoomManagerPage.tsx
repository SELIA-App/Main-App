import { useMemo, useRef, useState } from "react";
import { useParams } from "@tanstack/react-router";
import {
  useCreateRoom,
  useDeleteRoom,
  useEventHotels,
  useHotelBoard,
  useMovePlacement,
  useOperationalParticipants,
  useRooms,
  useSetRoomOccupants,
} from "@/application/accommodation";
import { useMe } from "@/application/me";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type {
  OperationalParticipantDto,
  RoomDto,
} from "@/core/entities/accommodation";
import { canManageRooms } from "@/ui/components/accommodation/scopes";
import { roleLabel } from "@/ui/components/accommodation/labels";
import { useParticipantSheets } from "@/ui/components/accommodation/useParticipantSheets";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { toast } from "sonner";
import { Eye, Pencil, Plus, Trash2, X } from "lucide-react";

const DRAG_TYPE = "application/x-registration-id";

/**
 * A group member joined against the participants projection, same pattern as
 * `HotelsGroupsPage`'s `BoardMember` (Task 8) — the board endpoint gives only
 * `{ registrationId, participationRole }` per member, so name/room/etc. come
 * from `useOperationalParticipants`, joined by `registrationId`. `undefined`
 * when the projection has no matching row, which renders as `—`.
 */
interface GroupMember {
  registrationId: string;
  participationRole: string;
  row: OperationalParticipantDto | undefined;
}

/**
 * `Настаняване → {hotel}` — manual room assignment by drag and drop.
 *
 * `PUT /rooms/:roomId/occupants` REPLACES a room's occupant list, so every
 * write below sends the room's RESULTING membership (current occupants ± the
 * one person being moved), never a diff. A participant occupies at most one
 * room, so dropping someone already roomed elsewhere moves them — the server
 * clears their old room as part of the same write, which is why this screen
 * invalidates and refetches rather than patching a single room's cache entry
 * (see `useSetRoomOccupants`'s doc in `application/accommodation.ts`).
 *
 * Two divergences from a naive reading of the brief, both forced by the actual
 * wire shapes (mirroring Task 1's corrections):
 * - The right pane renders rooms from `useHotelBoard`, not `useRooms`.
 *   `listRooms` (what `useRooms` calls) never carries an `occupants` field at
 *   all — not even an empty array — while `getHotelBoard`'s rooms always do
 *   (mapped explicitly in the gateway). Rendering occupancy off `useRooms`
 *   would dereference `undefined` on every room. `useRooms` is still produced
 *   here (per this task's interface) but isn't the render source.
 * - The hotel's display name comes from `useEventHotels`, keyed by
 *   `eventHotelId` (== `EventHotelSummary.id`), falling back to the board's
 *   own `name` (the hotel desk's derived list lacks a hotel nobody is in).
 *
 * Room writes (create/delete/occupant changes) require `accommodation:rooms`
 * or `accommodation:admin`, the same set as the GETs. `mayWrite` still gates
 * every write affordance (a bookmarked URL renders read-only), matching the discipline
 * `HotelsGroupsPage` already applies to its own move control.
 *
 * DATA-LOSS RACE (fixed): because every write here sends the room's full
 * RESULTING membership built from the rendered `occupants` snapshot, two
 * writes targeting the SAME room whose in-flight windows overlap can each
 * read a snapshot that predates the other's refetch — the second write then
 * silently omits whatever the first one just added. Closing that window took
 * three changes, any one missing leaves it open:
 * 1. `invalidateRooms` (in `application/accommodation.ts`) now returns the
 *    combined invalidation promise instead of discarding it, so a write's
 *    `isPending` (and thus this page's `pendingParticipantIds` /
 *    `pendingRoomWriteIds`, both cleared from the mutation's `onSettled`)
 *    stays true until the refetched board/rooms/participants data has
 *    actually landed — not just until the network PUT resolves.
 * 2. `pendingRoomWriteIds` below is a lock keyed by room, not the
 *    participant. `pendingParticipantIds` alone cannot serialize two
 *    DIFFERENT people dropped on the same room in quick succession — those
 *    are two different registrationIds and never collide in that set. While
 *    a room is locked it refuses further drops and disables its remove
 *    buttons, with a visible "Записва…" badge (never a silent no-op that
 *    would look like a failed drag).
 * 3. A drop moves a participant OUT of whatever room they currently occupy —
 *    `PUT /rooms/:roomId/occupants` is keyed on `registrationId` alone and
 *    upserts their assignment, so a write to their OLD room built from a
 *    stale snapshot re-asserts them there and silently reverses the move.
 *    `handleDrop` below therefore looks up the dragged participant's current
 *    room (`participantByRegistrationId`, the same projection the group list
 *    already reads for the "Стая X" hint) and locks it exactly like the
 *    destination for the duration of the write — point 2's guards then apply
 *    to it automatically, because they key off `pendingRoomWriteIds`, not off
 *    "destination" as a distinct concept. Without this, dropping/removing
 *    against the SOURCE room while the move is in flight reads a snapshot
 *    that still lists the person who has already left, and the resulting
 *    write silently drags them back — see the fix history for the exact
 *    repro (Room A `[P1, P2]` → drag P2 onto Room B → before B's refetch
 *    lands, remove P1 from A → P2 reappears in A, B refetches empty).
 */
export function RoomManagerPage() {
  const { eventHotelId } = useParams({ strict: false }) as {
    eventHotelId?: string;
  };
  const resolvedEventHotelId = eventHotelId ?? "";
  const { eventId } = useOperationalEvent();
  const board = useHotelBoard(eventId, resolvedEventHotelId);
  const rooms = useRooms(eventId, resolvedEventHotelId);
  const hotels = useEventHotels(eventId);
  const participants = useOperationalParticipants(eventId);
  const me = useMe();
  const createRoom = useCreateRoom(eventId, resolvedEventHotelId);
  const deleteRoom = useDeleteRoom(eventId, resolvedEventHotelId);
  const setOccupants = useSetRoomOccupants(eventId, resolvedEventHotelId);
  // The reception moves a whole travel group to another hotel (legacy):
  // `PATCH …/accommodation/placements/:travelGroupId` is rooms|admin.
  const movePlacement = useMovePlacement(eventId);
  const mayWrite = canManageRooms(me.data);
  // Детайли / Редактирай per room occupant — the hotel lists are checked
  // against these cards before they go out.
  const participantSheets = useParticipantSheets(eventId);

  const [addOpen, setAddOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [dragOverRoom, setDragOverRoom] = useState<string | null>(null);
  const [dragOverLeft, setDragOverLeft] = useState(false);
  const [roomFilter, setRoomFilter] = useState<"all" | "available">("all");
  const [roomSearch, setRoomSearch] = useState("");
  const [groupSearch, setGroupSearch] = useState("");
  // Where inside the card the pointer grabbed it, so the drag image follows
  // the cursor from the same spot instead of snapping to the corner.
  const dragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  /**
   * The participant picked for tap-to-assign, if any.
   *
   * Drag-and-drop is the desktop interaction and stays exactly as it was, but
   * HTML5 drag events never fire on touch — no `dragstart`, no `drop` — so on
   * a phone or tablet dragging is not merely awkward, it is inert, and
   * dragging was the only way to put a participant in a room. Selecting then
   * placing gives touch a real path and, because it is built from buttons,
   * makes the same operation keyboard-reachable for the first time.
   *
   * Both paths converge on `handleDrop`, so the capacity warning and the
   * source/destination room locking below apply identically to either.
   */
  const [selectedParticipantId, setSelectedParticipantId] = useState<
    string | null
  >(null);
  // Per-room in-flight tracking for the delete control — one `useDeleteRoom()`
  // instance is shared by every room's ✕, so `deleteRoom.isPending` alone would
  // disable every room's button while any single delete is out.
  const [pendingRoomIds, setPendingRoomIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  // Per-participant in-flight tracking for drag/remove. A single write can
  // touch two rooms (see the module doc comment), so the resource this tracks
  // is the PERSON being moved, not either room — that is what a second drag of
  // the same person, or a race between drag and remove, must be serialized on.
  const [pendingParticipantIds, setPendingParticipantIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  // Per-DESTINATION-room in-flight tracking for occupant writes (add/remove),
  // separate from `pendingParticipantIds` above. That set alone cannot prevent
  // the data-loss race this page is built to avoid: `PUT` replaces a room's
  // whole occupant list, and the payload is built from the room's rendered
  // `occupants` snapshot. Two DIFFERENT people dropped onto the SAME room in
  // quick succession are two different registrationIds — `pendingParticipantIds`
  // never collides between them — yet the second write's snapshot can still
  // predate the first write's refetch and silently omit the first person. This
  // set locks the room itself: while a write targeting a room is outstanding
  // (its own mutation's `onSuccess` is still awaiting `invalidateRooms`, see
  // `application/accommodation.ts`), that room refuses further drops and its
  // remove buttons disable, with a visible "Записва…" affordance rather than a
  // silent no-op that would look like a failed drag.
  const [pendingRoomWriteIds, setPendingRoomWriteIds] = useState<
    ReadonlySet<string>
  >(() => new Set());

  const hotelName =
    hotels.data?.find((h) => h.id === resolvedEventHotelId)?.name ??
    board.data?.name ??
    "";

  const participantByRegistrationId = useMemo(() => {
    const map = new Map<string, OperationalParticipantDto>();
    for (const row of participants.data?.participants ?? []) {
      map.set(row.registration.id, row);
    }
    for (const row of participants.data?.historicalSubstitutions ?? []) {
      map.set(row.registration.id, row);
    }
    return map;
  }, [participants.data]);

  const substitutionMetaBySourceId = useMemo(() => {
    const map = new Map<string, { replacementId: string | null }>();
    const all = [
      ...(participants.data?.historicalSubstitutions ?? []),
      ...(participants.data?.participants ?? []),
    ];
    for (const h of all) {
      const reason = h.registration.cancellationReason ?? "";
      if (
        h.registration.status.startsWith("cancelled") ||
        reason.startsWith("Заменен от ")
      ) {
        const match = /\[ref:([a-f0-9-]+)/i.exec(reason);
        map.set(h.registration.id, {
          replacementId: match?.[1] ?? null,
        });
      }
    }
    return map;
  }, [participants.data]);

  const otherHotels = (hotels.data ?? []).filter(
    (h) => h.id !== resolvedEventHotelId,
  );

  const participantCount = useMemo(
    () => (board.data?.groups ?? []).reduce((n, g) => n + g.members.length, 0),
    [board.data],
  );

  // Everyone already in a room of this hotel; the left list shows the rest.
  const assignedRegistrationIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of board.data?.rooms ?? []) {
      for (const o of r.occupants ?? []) {
        if (!substitutionMetaBySourceId.has(o.registrationId)) {
          set.add(o.registrationId);
        }
      }
    }
    for (const [id, p] of participantByRegistrationId) {
      if (p.room?.id && !substitutionMetaBySourceId.has(id)) set.add(id);
    }
    return set;
  }, [board.data?.rooms, participantByRegistrationId, substitutionMetaBySourceId]);

  const unassignedCount = useMemo(
    () =>
      (board.data?.groups ?? []).reduce(
        (n, g) =>
          n +
          g.members.filter((m) => !assignedRegistrationIds.has(m.registrationId))
            .length,
        0,
      ),
    [board.data?.groups, assignedRegistrationIds],
  );

  const roomStats = useMemo(() => {
    const all = board.data?.rooms ?? [];
    let freeBeds = 0;
    let roomsWithFreeBeds = 0;
    for (const r of all) {
      const activeCount = (r.occupants ?? []).filter(
        (o) => !substitutionMetaBySourceId.has(o.registrationId),
      ).length;
      if (r.capacity !== null && activeCount < r.capacity) {
        freeBeds += r.capacity - activeCount;
        roomsWithFreeBeds += 1;
      }
    }
    return { totalRooms: all.length, freeBeds, roomsWithFreeBeds };
  }, [board.data?.rooms, substitutionMetaBySourceId]);

  const filteredRooms = useMemo(() => {
    let list = board.data?.rooms ?? [];
    if (roomFilter === "available") {
      list = list.filter((r) => {
        if (r.capacity === null) return false;
        const activeCount = (r.occupants ?? []).filter(
          (o) => !substitutionMetaBySourceId.has(o.registrationId),
        ).length;
        return activeCount < r.capacity;
      });
    }
    const q = roomSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          r.label.toLowerCase().includes(q) ||
          (r.occupants ?? []).some((o) => {
            const p = participantByRegistrationId.get(o.registrationId);
            return (
              p?.participant?.name?.toLowerCase().includes(q) ||
              p?.travelGroup?.name?.toLowerCase().includes(q) ||
              p?.school?.name?.toLowerCase().includes(q) ||
              p?.registration.code?.toLowerCase().includes(q)
            );
          }),
      );
    }
    return list;
  }, [
    board.data?.rooms,
    roomFilter,
    roomSearch,
    participantByRegistrationId,
    substitutionMetaBySourceId,
  ]);

  const filteredGroups = useMemo(() => {
    const allGroups = board.data?.groups ?? [];
    const q = groupSearch.trim().toLowerCase();
    if (!q) return allGroups;

    return allGroups
      .map(({ group, members: rawMembers }) => {
        const groupMatches = group.name.toLowerCase().includes(q);
        if (groupMatches) {
          return { group, members: rawMembers };
        }
        const matchingMembers = rawMembers.filter((m) => {
          const row = participantByRegistrationId.get(m.registrationId);
          return (
            row?.participant?.name?.toLowerCase().includes(q) ||
            row?.school?.name?.toLowerCase().includes(q) ||
            row?.registration.code?.toLowerCase().includes(q)
          );
        });
        if (matchingMembers.length > 0) {
          const schoolMatches = rawMembers.some((m) =>
            participantByRegistrationId
              .get(m.registrationId)
              ?.school?.name?.toLowerCase()
              .includes(q),
          );
          return {
            group,
            members: schoolMatches ? rawMembers : matchingMembers,
          };
        }
        return null;
      })
      .filter((g): g is NonNullable<typeof g> => g !== null);
  }, [board.data?.groups, groupSearch, participantByRegistrationId]);

  function markParticipantPending(registrationId: string): void {
    setPendingParticipantIds((prev) => new Set(prev).add(registrationId));
  }

  function clearParticipantPending(registrationId: string): void {
    setPendingParticipantIds((prev) => {
      const next = new Set(prev);
      next.delete(registrationId);
      return next;
    });
  }

  function markRoomWritePending(roomId: string): void {
    setPendingRoomWriteIds((prev) => new Set(prev).add(roomId));
  }

  function clearRoomWritePending(roomId: string): void {
    setPendingRoomWriteIds((prev) => {
      const next = new Set(prev);
      next.delete(roomId);
      return next;
    });
  }

  /**
   * Handle a drop. `PUT` replaces the destination room's list, so we send its
   * current occupants plus the dropped person — never just the new person
   * alone, which would silently unroom everyone else already there. If they
   * were in another room the SERVER moves them out of it as part of this same
   * write — but this page must not leave that other room's rendered snapshot
   * stale while the move is in flight (see the module doc's point 3), so the
   * source room is looked up and locked here too, even though no write is
   * sent to it directly.
   *
   * Guarded on `pendingRoomWriteIds` for BOTH destination and source (not
   * just `pendingParticipantIds`): a second write touching either room while
   * this drop's write is still in flight must not fire, because its
   * `occupants`/participants snapshot may still be the pre-write one — see
   * the state's doc comment above.
   */
  function handleDrop(room: RoomDto, registrationId: string): void {
    setDragOverRoom(null);
    setSelectedParticipantId(null);
    if (!mayWrite || pendingParticipantIds.has(registrationId)) return;

    // The room this participant currently occupies, per the shared
    // participants projection — the same field the group list already reads
    // for the "Стая X" hint on the drag chip. `null` when they have no room.
    const sourceRoomId = participantByRegistrationId.get(registrationId)?.room
      ?.id ?? null;
    const movesRoom = sourceRoomId !== null && sourceRoomId !== room.id;

    if (
      pendingRoomWriteIds.has(room.id) ||
      (movesRoom && pendingRoomWriteIds.has(sourceRoomId))
    ) {
      return;
    }
    const occupants = room.occupants ?? [];
    // Already in this room: no membership change, so no request should fire.
    if (occupants.some((o) => o.registrationId === registrationId)) return;

    // Check if the dropped participant is the replacement of a substituted occupant in this room
    const replacedOccupant = occupants.find((o) => {
      const meta = substitutionMetaBySourceId.get(o.registrationId);
      return meta?.replacementId === registrationId;
    });

    let next: string[];
    if (replacedOccupant) {
      next = occupants
        .filter((o) => o.registrationId !== replacedOccupant.registrationId)
        .map((o) => o.registrationId)
        .concat(registrationId);
      toast.success(`Заместникът зае освободеното легло в стая ${room.label}.`);
    } else {
      next = [...occupants.map((o) => o.registrationId), registrationId];
      if (room.capacity !== null && next.length >= room.capacity) {
        // Capacity is advisory — warn, never block.
        toast.warning(
          `Стая ${room.label}: ${next.length} от ${room.capacity} места.`,
        );
      }
    }
    markParticipantPending(registrationId);
    markRoomWritePending(room.id);
    if (movesRoom) markRoomWritePending(sourceRoomId);
    setOccupants.mutate(
      { roomId: room.id, registrationIds: next },
      {
        onSettled: () => {
          clearParticipantPending(registrationId);
          clearRoomWritePending(room.id);
          if (movesRoom) clearRoomWritePending(sourceRoomId);
        },
      },
    );
  }

  /** Remove one occupant: send the room's remaining membership. */
  function removeOccupant(room: RoomDto, registrationId: string): void {
    if (
      !mayWrite ||
      pendingParticipantIds.has(registrationId) ||
      pendingRoomWriteIds.has(room.id)
    ) {
      return;
    }
    markParticipantPending(registrationId);
    markRoomWritePending(room.id);
    setOccupants.mutate(
      {
        roomId: room.id,
        registrationIds: (room.occupants ?? [])
          .map((o) => o.registrationId)
          .filter((id) => id !== registrationId),
      },
      {
        onSettled: () => {
          clearParticipantPending(registrationId);
          clearRoomWritePending(room.id);
        },
      },
    );
  }

  /** Dropping a roomed participant on the left list takes them out of their room. */
  function handleUnassign(registrationId: string): void {
    setDragOverLeft(false);
    if (!mayWrite || pendingParticipantIds.has(registrationId)) return;
    const sourceRoomId = participantByRegistrationId.get(registrationId)?.room?.id;
    const sourceRoom = (board.data?.rooms ?? []).find(
      (r) =>
        r.id === sourceRoomId ||
        (r.occupants ?? []).some((o) => o.registrationId === registrationId),
    );
    if (sourceRoom) removeOccupant(sourceRoom, registrationId);
  }

  const genderText = (row?: OperationalParticipantDto): string | null => {
    const g = row?.participant?.gender ?? row?.registration.tshirtGender ?? null;
    return g === "male" ? "Мъж" : g === "female" ? "Жена" : null;
  };

  /**
   * One participant as a legacy card: blue when expected, red when they won't
   * come. Draggable (desktop) and tappable (touch / keyboard: pick, then
   * "Настани тук" on a room); `onRemove` shows the remove control for a
   * roomed occupant.
   */
  const renderParticipantCard = (
    registrationId: string,
    role: string,
    row?: OperationalParticipantDto,
    onRemove?: () => void,
  ) => {
    const isPending = pendingParticipantIds.has(registrationId);
    const willAttend = row?.logistics.willAttend ?? true;
    const isSelected = selectedParticipantId === registrationId;
    const isSubstituted = substitutionMetaBySourceId.has(registrationId);
    const replacementId = substitutionMetaBySourceId.get(registrationId)?.replacementId;
    const replacementRow = replacementId
      ? participantByRegistrationId.get(replacementId)
      : undefined;
    const gender = genderText(row);
    const school = row?.school?.name ?? "";
    return (
      <div
        key={registrationId}
        draggable={mayWrite && !isPending && !isSubstituted}
        onPointerDown={(e) => {
          if (isSubstituted) return;
          if (e.clientX > 0 && e.clientY > 0) {
            const rect = e.currentTarget.getBoundingClientRect();
            dragOffsetRef.current = {
              x: Math.max(0, e.clientX - rect.left),
              y: Math.max(0, e.clientY - rect.top),
            };
          }
        }}
        onDragStart={(e) => {
          if (isSubstituted) return;
          e.dataTransfer.setData(DRAG_TYPE, registrationId);
          e.dataTransfer.effectAllowed = "move";
          const rect = e.currentTarget.getBoundingClientRect();
          e.dataTransfer.setDragImage?.(
            e.currentTarget,
            Math.min(dragOffsetRef.current.x, rect.width || 300),
            Math.min(dragOffsetRef.current.y, rect.height || 60),
          );
        }}
        onClick={() => {
          if (mayWrite && !isPending && !onRemove && !isSubstituted) {
            setSelectedParticipantId((prev) =>
              prev === registrationId ? null : registrationId,
            );
          }
        }}
        aria-pressed={onRemove || isSubstituted ? undefined : isSelected}
        className={`relative select-none rounded-md border p-2.5 transition-all ${
          isSubstituted
            ? "border-amber-300/80 bg-amber-50/60 dark:border-amber-700/60 dark:bg-amber-950/20 border-dashed opacity-85 hover:opacity-100"
            : isSelected
              ? "border-primary bg-primary/15 ring-2 ring-primary"
              : willAttend
                ? "border-blue-300 bg-blue-100/80 shadow-xs hover:border-blue-400 hover:bg-blue-200/70 dark:border-blue-600 dark:bg-blue-900/40 dark:hover:bg-blue-900/60"
                : "border-rose-300 bg-rose-100/80 dark:border-rose-800 dark:bg-rose-950/40"
        } ${mayWrite && !isPending && !isSubstituted ? "cursor-grab active:cursor-grabbing" : "cursor-default"} ${
          isPending ? "pointer-events-none opacity-50" : ""
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span
              className={`truncate text-sm font-semibold ${
                isSubstituted
                  ? "line-through text-muted-foreground"
                  : "text-foreground"
              }`}
            >
              {row?.participant?.name ?? row?.registration.code ?? "—"}
            </span>
            {isSubstituted ? (
              <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-700">
                ЗАМЕНЕН (ОСВОБОДЕНО)
              </span>
            ) : !willAttend ? (
              <span className="shrink-0 text-xs font-bold text-rose-600 dark:text-rose-400">
                НЯМА ДА ДОЙДЕ
              </span>
            ) : null}
            {gender ? (
              <span className="shrink-0 text-xs font-semibold text-pink-600 dark:text-pink-400">
                ({gender})
              </span>
            ) : null}
            <span className="shrink-0 text-xs font-medium text-blue-600 dark:text-blue-400">
              [{roleLabel(role).toLowerCase()}]
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {participantSheets.mayManage && row && !isSubstituted ? (
              <>
                <button
                  type="button"
                  title="Детайли"
                  onClick={(e) => {
                    e.stopPropagation();
                    participantSheets.view(row);
                  }}
                  className="rounded p-1 text-primary transition-colors hover:bg-background/80 hover:text-primary/70"
                >
                  <Eye className="size-3.5" />
                </button>
                <button
                  type="button"
                  title="Редактирай"
                  onClick={(e) => {
                    e.stopPropagation();
                    participantSheets.edit(row);
                  }}
                  className="rounded p-1 text-primary transition-colors hover:bg-background/80 hover:text-primary/70"
                >
                  <Pencil className="size-3.5" />
                </button>
              </>
            ) : null}
            {mayWrite && onRemove ? (
              <button
                type="button"
                title={isSubstituted ? "Освободи леглото окончателно" : "Премахни от стаята"}
                disabled={isPending}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove();
                }}
                className={`rounded p-1 transition-colors hover:bg-background/80 ${
                  isSubstituted
                    ? "text-amber-700 hover:text-destructive dark:text-amber-400"
                    : "text-blue-600 hover:text-destructive dark:text-blue-400"
                } disabled:opacity-50`}
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
        </div>
        {isSubstituted && replacementRow ? (
          <div className="mt-1 text-xs text-amber-900/90 dark:text-amber-300/90 font-medium truncate">
            Заменен от: {replacementRow.participant?.name ?? replacementRow.registration.code}
          </div>
        ) : null}
        {school || (onRemove && row?.travelGroup?.name) ? (
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {school ? <span className="truncate">{school}</span> : null}
            {onRemove && row?.travelGroup?.name ? (
              <span className="truncate font-medium text-foreground/80">
                {school ? "· " : ""}Група: {row.travelGroup.name}
              </span>
            ) : null}
          </div>
        ) : null}
        {row?.logistics.note ? (
          <div className="mt-0.5 break-words text-xs italic text-muted-foreground/80">
            Бележка: {row.logistics.note}
          </div>
        ) : null}
      </div>
    );
  };

  function handleMoveGroup(groupId: string, groupName: string, toHotelId: string): void {
    if (!mayWrite || !toHotelId) return;
    const target = hotels.data?.find((h) => h.id === toHotelId)?.name ?? "";
    if (
      !window.confirm(
        `Преместване на група ${groupName} в ${target}? Стаите на групата в този хотел се освобождават.`,
      )
    ) {
      return;
    }
    movePlacement.mutate({
      travelGroupId: groupId,
      eventHotelId: toHotelId,
      pinned: true,
    });
  }

  function handleDeleteRoom(room: RoomDto): void {
    // Gate on BOTH the delete-specific lock and the occupant-write lock: an
    // occupant write (drop/remove) targeting this room — as either its
    // destination or, per the module doc's point 3, the SOURCE of a move —
    // may still be building its payload from this room's pre-delete
    // snapshot; deleting underneath it would resurrect the room via the
    // write's own upsert.
    if (!mayWrite || pendingRoomIds.has(room.id) || pendingRoomWriteIds.has(room.id)) {
      return;
    }
    if (
      !window.confirm(
        `Изтриване на стая ${room.label}? Настанените ще останат без стая.`,
      )
    ) {
      return;
    }
    setPendingRoomIds((prev) => new Set(prev).add(room.id));
    deleteRoom.mutate(room.id, {
      onSettled: () =>
        setPendingRoomIds((prev) => {
          const next = new Set(prev);
          next.delete(room.id);
          return next;
        }),
    });
  }

  if (board.isLoading || rooms.isLoading || participants.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <div>
      <PageTitle>Настаняване: {hotelName}</PageTitle>

      {/* Sticky, because on a phone the two panes stack: the participant is
          picked at the top of the page and the rooms are a long scroll below,
          so without this the only indication of what is selected scrolls out
          of sight before the target is reached.
          `bg-muted`, not a tinted `bg-primary/10`: a sticky bar has the page
          moving underneath it, and at 10% alpha the participant chips read
          straight through the text. */}
      {selectedParticipantId ? (
        <div className="sticky top-0 z-20 mt-4 flex items-center justify-between gap-3 rounded-lg border border-primary bg-muted px-3 py-2">
          <p className="min-w-0 text-sm">
            <span className="text-muted-foreground">Избран: </span>
            <span className="font-semibold break-words">
              {participantByRegistrationId.get(selectedParticipantId)
                ?.participant?.name ?? "—"}
            </span>
            <span className="block text-xs text-muted-foreground">
              Изберете стая по-долу.
            </span>
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="min-h-11 shrink-0"
            onClick={() => setSelectedParticipantId(null)}
          >
            Откажи
          </Button>
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* Left: the hotel's groups with the participants still without a room. */}
        <section
          onDragOver={(e) => {
            if (!mayWrite) return;
            e.preventDefault();
            setDragOverLeft(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget.contains(e.relatedTarget as Node)) return;
            setDragOverLeft(false);
          }}
          onDrop={(e) => {
            if (!mayWrite) return;
            e.preventDefault();
            const id = e.dataTransfer.getData(DRAG_TYPE);
            if (id) handleUnassign(id);
          }}
          className={`rounded-lg border bg-card p-3.5 transition-colors ${
            dragOverLeft
              ? "border-primary bg-primary/5 ring-2 ring-primary/20"
              : "border-border"
          }`}
        >
          <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-foreground">Участници</h2>
              <span className="mt-1 inline-block rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                {participantCount} участници
                {unassignedCount < participantCount
                  ? ` (${unassignedCount} чакащи настаняване)`
                  : ""}
              </span>
            </div>
            <Input
              type="text"
              placeholder="Търси група или участник..."
              value={groupSearch}
              onChange={(e) => setGroupSearch(e.target.value)}
              className="h-8 max-w-[220px] text-xs"
            />
          </header>

          {/* Capped and independently scrollable only from `lg`, where the two
              panes sit side by side. Stacked on a phone they are sections of
              the page, and a capped box inside a scrolling page would be two
              competing scroll surfaces. */}
          <div className="space-y-3 pr-1 lg:max-h-[75vh] lg:overflow-auto">
            {filteredGroups.map(({ group, members: rawMembers }) => {
              const members: GroupMember[] = rawMembers.map((m) => ({
                registrationId: m.registrationId,
                participationRole: m.participationRole,
                row: participantByRegistrationId.get(m.registrationId),
              }));
              const unassigned = members.filter(
                (m) => !assignedRegistrationIds.has(m.registrationId),
              );
              const firstSchool = members.find((m) => m.row?.school)?.row?.school;
              const schoolName = firstSchool?.name ?? "";
              return (
                <article
                  key={group.id}
                  className="rounded-lg border border-blue-300/80 bg-card p-3 shadow-xs dark:border-blue-800"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-foreground">
                      Група {group.name} - ({members.length} участника)
                    </h3>
                    {mayWrite && otherHotels.length > 0 ? (
                      <select
                        aria-label={`Премести група ${group.name} в друг хотел`}
                        className="max-w-[10rem] shrink-0 rounded-md border border-input bg-background px-1.5 py-1 text-xs disabled:opacity-60"
                        value=""
                        disabled={movePlacement.isPending}
                        onChange={(e) =>
                          handleMoveGroup(group.id, group.name, e.target.value)
                        }
                      >
                        <option value="">Премести в…</option>
                        {otherHotels.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                  {schoolName ? (
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground/80">Училище:</span>{" "}
                      {schoolName}
                    </div>
                  ) : null}
                  {unassigned.length > 0 ? (
                    <div className="mt-2.5 space-y-1.5">
                      {unassigned.map((m) =>
                        renderParticipantCard(
                          m.registrationId,
                          m.participationRole,
                          m.row,
                        ),
                      )}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs italic text-muted-foreground">
                      Всички участници от групата са настанени.
                    </p>
                  )}
                </article>
              );
            })}

            {filteredGroups.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {(board.data?.groups ?? []).length === 0
                  ? "Няма групи."
                  : "Няма намерени групи, отговарящи на търсенето."}
              </p>
            ) : null}
          </div>
        </section>

        {/* Right: rooms as drop targets. Rendered from the board (occupants
            always populated), not `useRooms` — see the module doc comment. */}
        <section className="rounded-lg border border-border bg-card p-3.5">
          <header className="mb-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-foreground">Списък със стаи</h2>
                <span className="text-xs text-muted-foreground">
                  ({roomStats.totalRooms} общо
                  {roomStats.freeBeds > 0
                    ? ` · ${roomStats.freeBeds} свободни легла в ${roomStats.roomsWithFreeBeds} стаи`
                    : " · няма свободни легла"}
                  )
                </span>
              </div>
              {mayWrite ? (
                <button
                  type="button"
                  title="Добави нова стая"
                  onClick={() => setAddOpen(true)}
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white shadow-xs transition-colors hover:bg-indigo-700"
                >
                  <Plus className="size-4" />
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-md border border-input bg-muted/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setRoomFilter("all")}
                  className={`rounded px-2 py-1 transition-colors ${
                    roomFilter === "all"
                      ? "bg-background font-semibold text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Всички ({roomStats.totalRooms})
                </button>
                <button
                  type="button"
                  onClick={() => setRoomFilter("available")}
                  className={`rounded px-2 py-1 transition-colors ${
                    roomFilter === "available"
                      ? "bg-emerald-600 font-semibold text-white shadow-xs"
                      : "font-medium text-emerald-800 hover:bg-emerald-500/10 dark:text-emerald-400"
                  }`}
                >
                  Свободни места ({roomStats.roomsWithFreeBeds})
                </button>
              </div>
              <Input
                type="text"
                placeholder="Търси стая, участник или група..."
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
                className="h-8 max-w-[220px] text-xs"
              />
            </div>
          </header>

          <div className="space-y-3 pr-1 lg:max-h-[75vh] lg:overflow-auto">
            {filteredRooms.map((room) => {
              const occupants = room.occupants ?? [];
              const isDeleting = pendingRoomIds.has(room.id);
              // The per-room occupant-write lock (see the state's doc
              // comment): covers a room whether it is the DESTINATION of a
              // drop or the SOURCE a participant is moved out of. While set,
              // the room neither accepts a drop nor allows a remove/delete —
              // shown as a visible "Записва…" state, not a silent no-op.
              const isRoomLocked = pendingRoomWriteIds.has(room.id);
              const activeOccupants = occupants.filter(
                (o) => !substitutionMetaBySourceId.has(o.registrationId),
              );
              const freeBeds =
                room.capacity !== null
                  ? Math.max(0, room.capacity - activeOccupants.length)
                  : 0;
              // A selected participant makes every room a candidate — except
              // the one they already occupy.
              const alreadyHere =
                selectedParticipantId !== null &&
                occupants.some((o) => o.registrationId === selectedParticipantId);
              const isPlacementTarget =
                mayWrite && selectedParticipantId !== null && !alreadyHere;
              return (
                <article
                  key={room.id}
                  onDragOver={(e) => {
                    if (!mayWrite || isRoomLocked) return;
                    e.preventDefault();
                    setDragOverRoom(room.id);
                  }}
                  onDragLeave={(e) => {
                    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                    setDragOverRoom(null);
                  }}
                  onDrop={(e) => {
                    if (!mayWrite || isRoomLocked) return;
                    e.preventDefault();
                    setDragOverRoom(null);
                    const id = e.dataTransfer.getData(DRAG_TYPE);
                    if (id) handleDrop(room, id);
                  }}
                  aria-busy={isRoomLocked}
                  className={`rounded-lg border p-3.5 transition-all ${
                    dragOverRoom === room.id || (isPlacementTarget && !isRoomLocked)
                      ? "border-primary bg-primary/10 shadow-md ring-2 ring-primary/30"
                      : "border-border bg-card shadow-xs"
                  } ${isRoomLocked ? "cursor-not-allowed opacity-60" : ""}`}
                >
                  <div className="flex items-center justify-between pb-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-foreground">
                        Стая {room.label}
                      </h3>
                      {room.capacity !== null ? (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            freeBeds > 0
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300"
                              : "border-border bg-muted text-muted-foreground"
                          }`}
                        >
                          {activeOccupants.length} / {room.capacity} места
                          {freeBeds > 0 ? ` (${freeBeds} свободни)` : ""}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isRoomLocked ? (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          Записва…
                        </span>
                      ) : null}
                      {mayWrite ? (
                        <button
                          type="button"
                          title="Изтрий стаята"
                          disabled={isDeleting || isRoomLocked}
                          className="rounded p-1 text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
                          onClick={() => handleDeleteRoom(room)}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Explicit button rather than a click handler on the card:
                      the card already contains the delete-room control and a
                      remove control per occupant, so a card-wide tap target
                      would have to guess which taps were meant for it. */}
                  {isPlacementTarget ? (
                    <Button
                      type="button"
                      size="sm"
                      className="mb-2 min-h-11 w-full"
                      disabled={isRoomLocked}
                      onClick={() => handleDrop(room, selectedParticipantId)}
                    >
                      Настани тук
                    </Button>
                  ) : null}
                  {alreadyHere ? (
                    <p className="mb-2 text-xs text-muted-foreground">
                      Вече е в тази стая.
                    </p>
                  ) : null}

                  <div className="mt-1 space-y-1.5">
                    {occupants.length === 0 ? (
                      <div className="rounded border border-dashed border-border/80 py-3.5 text-center text-xs text-muted-foreground">
                        Няма настанени участници. Плъзнете участник тук или
                        изберете участник и „Настани тук“.
                      </div>
                    ) : (
                      occupants.map((o) => {
                        const occupantRow = participantByRegistrationId.get(
                          o.registrationId,
                        );
                        return renderParticipantCard(
                          o.registrationId,
                          occupantRow?.registration.participationRole ?? "student",
                          occupantRow,
                          () => removeOccupant(room, o.registrationId),
                        );
                      })
                    )}
                  </div>
                </article>
              );
            })}

            {filteredRooms.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {(board.data?.rooms ?? []).length === 0
                  ? "Няма създадени стаи."
                  : roomFilter === "available"
                    ? "Няма стаи със свободни места."
                    : "Няма намерени стаи по зададените критерии."}
              </p>
            ) : null}
          </div>
        </section>
      </div>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Нова стая</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="room-label">Номер на стая:</Label>
            <Input
              id="room-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="напр. 210"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
              Затвори
            </Button>
            <Button
              type="button"
              disabled={!label.trim() || createRoom.isPending}
              onClick={() => {
                createRoom.mutate(label.trim(), {
                  onSuccess: () => {
                    setLabel("");
                    setAddOpen(false);
                  },
                  // Duplicate label (409) is already surfaced as a toast by
                  // `useCreateRoom`'s own `onError` — the dialog just stays
                  // open with the label still in the field so the operator
                  // can correct it, rather than failing silently.
                });
              }}
            >
              Запази
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {participantSheets.sheets}
    </div>
  );
}
