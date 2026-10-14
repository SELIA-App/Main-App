import { useMemo, useState } from "react";
import { useParams } from "@tanstack/react-router";
import {
  useCreateRoom,
  useDeleteRoom,
  useEventHotels,
  useHotelBoard,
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
import { ActionsCell } from "@/ui/components/accommodation/ActionsCell";
import { genderLabel, roleLabel } from "@/ui/components/accommodation/labels";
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
 *   `eventHotelId` (== `EventHotelSummary.id`) — `HotelBoardDto` itself has no
 *   name field at all, only `eventHotelId`/`hotelId`.
 *
 * Room writes (create/delete/occupant changes) require `manage:accommodation:rooms`
 * specifically — an admin holding only `manage:accommodation` can view this
 * board (the GETs accept either scope) but would 403 on a write. `mayWrite`
 * gates every write affordance for that reason, matching the discipline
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
  const mayWrite = canManageRooms(me.data);
  // Детайли / Редактирай per room occupant — the hotel lists are checked
  // against these cards before they go out.
  const participantSheets = useParticipantSheets(eventId);

  const [addOpen, setAddOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [dragOverRoom, setDragOverRoom] = useState<string | null>(null);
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
    board.data?.hotelId ??
    "";

  const participantByRegistrationId = useMemo(() => {
    const map = new Map<string, OperationalParticipantDto>();
    for (const row of participants.data?.participants ?? []) {
      map.set(row.registration.id, row);
    }
    return map;
  }, [participants.data]);

  const participantCount = useMemo(
    () => (board.data?.groups ?? []).reduce((n, g) => n + g.members.length, 0),
    [board.data],
  );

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

    const next = [...occupants.map((o) => o.registrationId), registrationId];
    if (room.capacity !== null && next.length >= room.capacity) {
      // Capacity is advisory — warn, never block.
      toast.warning(
        `Стая ${room.label}: ${next.length} от ${room.capacity} места.`,
      );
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

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        {/* Left: the hotel's groups, draggable. */}
        <section className="rounded-lg border border-border bg-card p-3">
          <header className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Участници</h2>
            <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success">
              {participantCount} участници
            </span>
          </header>

          {/* Capped and independently scrollable only from `lg`, where the two
              panes sit side by side and each needs its own scroll. Stacked on
              a phone they are just sections of the page, and a 70vh box inside
              a page that also scrolls means two competing scroll surfaces. */}
          <div className="space-y-3 lg:max-h-[70vh] lg:overflow-auto">
            {(board.data?.groups ?? []).map(({ group, members: rawMembers }) => {
              const members: GroupMember[] = rawMembers.map((m) => ({
                registrationId: m.registrationId,
                participationRole: m.participationRole,
                row: participantByRegistrationId.get(m.registrationId),
              }));

              return (
                <article
                  key={group.id}
                  className="rounded-md border border-border bg-background p-3"
                >
                  <h3 className="text-sm font-semibold">
                    Група {group.name} - ({members.length} участника)
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {members.map((m) => {
                      const room = m.row?.room ?? null;
                      const isPending = pendingParticipantIds.has(
                        m.registrationId,
                      );
                      const isSelected =
                        selectedParticipantId === m.registrationId;
                      return (
                        <button
                          type="button"
                          key={m.registrationId}
                          // Still draggable — the desktop interaction is
                          // unchanged. A button can carry both, so the two
                          // paths share one element rather than one being a
                          // touch-only duplicate that drifts.
                          draggable={mayWrite && !isPending}
                          onDragStart={(e) =>
                            e.dataTransfer.setData(DRAG_TYPE, m.registrationId)
                          }
                          disabled={!mayWrite || isPending}
                          aria-pressed={isSelected}
                          onClick={() =>
                            setSelectedParticipantId((prev) =>
                              prev === m.registrationId
                                ? null
                                : m.registrationId,
                            )
                          }
                          className={`inline-flex min-h-11 items-center rounded-full px-3 text-xs font-medium sm:min-h-0 sm:px-2 sm:py-0.5 ${
                            mayWrite && !isPending
                              ? "cursor-grab"
                              : "cursor-default"
                          } ${
                            isSelected
                              ? "bg-primary text-primary-foreground ring-2 ring-primary ring-offset-1 ring-offset-background"
                              : room
                                ? "bg-muted text-muted-foreground"
                                : "bg-secondary text-secondary-foreground"
                          } ${isPending ? "opacity-50" : ""}`}
                          title={[
                            room
                              ? `Стая ${room.label} · ${roleLabel(m.participationRole)}`
                              : roleLabel(m.participationRole),
                            m.row?.logistics.note
                              ? `Бележка: ${m.row.logistics.note}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join("\n")}
                        >
                          {m.row?.participant?.name ?? "—"}
                          {room ? ` · ${room.label}` : ""}
                          {m.row?.logistics.note ? " ✎" : ""}
                        </button>
                      );
                    })}
                  </div>
                  {/* Staff notes (legacy коментар) — the rooming requests
                      the receptionist honours, e.g. "настанени заедно".
                      Read-only here; written from Участници/Регистратура. */}
                  {members.some((m) => m.row?.logistics.note) ? (
                    <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                      {members
                        .filter((m) => m.row?.logistics.note)
                        .map((m) => (
                          <li key={m.registrationId} className="break-words">
                            <span className="font-medium">
                              {m.row?.participant?.name ?? "—"}:
                            </span>{" "}
                            {m.row?.logistics.note}
                          </li>
                        ))}
                    </ul>
                  ) : null}
                </article>
              );
            })}

            {(board.data?.groups ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Няма групи.</p>
            ) : null}
          </div>
        </section>

        {/* Right: rooms as drop targets. Rendered from the board (occupants
            always populated), not `useRooms` — see the module doc comment. */}
        <section className="rounded-lg border border-border bg-card p-3">
          <header className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Управление на стаи</h2>
            {mayWrite ? (
              <Button type="button" size="sm" onClick={() => setAddOpen(true)}>
                + Стая
              </Button>
            ) : null}
          </header>

          {/* Capped and independently scrollable only from `lg`, where the two
              panes sit side by side and each needs its own scroll. Stacked on
              a phone they are just sections of the page, and a 70vh box inside
              a page that also scrolls means two competing scroll surfaces. */}
          <div className="space-y-3 lg:max-h-[70vh] lg:overflow-auto">
            {(board.data?.rooms ?? []).map((room) => {
              const occupants = room.occupants ?? [];
              const isDeleting = pendingRoomIds.has(room.id);
              // The per-room occupant-write lock (see the state's doc
              // comment): keyed by room, so it covers a room whether it is
              // the DESTINATION of a drop or the SOURCE a participant is
              // being moved out of (module doc's point 3). While set, the
              // room must neither accept a drop nor allow a remove/delete —
              // surfaced below as a visible "Записва…" busy state, not a
              // silent no-op.
              const isRoomLocked = pendingRoomWriteIds.has(room.id);
              // A selected participant makes every room a candidate — except
              // the one they already occupy, where placing is a no-op that
              // `handleDrop` would drop on the floor anyway.
              const alreadyHere =
                selectedParticipantId !== null &&
                occupants.some(
                  (o) => o.registrationId === selectedParticipantId,
                );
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
                  onDragLeave={() => setDragOverRoom(null)}
                  onDrop={(e) => {
                    if (!mayWrite || isRoomLocked) return;
                    e.preventDefault();
                    const id = e.dataTransfer.getData(DRAG_TYPE);
                    if (id) handleDrop(room, id);
                  }}
                  aria-busy={isRoomLocked}
                  className={`rounded-md border p-3 transition-colors ${
                    dragOverRoom === room.id ||
                    (isPlacementTarget && !isRoomLocked)
                      ? "border-primary bg-primary/5"
                      : "border-border bg-background"
                  } ${isRoomLocked ? "opacity-60 cursor-not-allowed" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Стая {room.label}</h3>
                    <div className="flex items-center gap-2">
                      {isRoomLocked ? (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          Записва…
                        </span>
                      ) : null}
                      <span className="text-xs text-muted-foreground">
                        {occupants.length}
                        {room.capacity !== null ? ` / ${room.capacity}` : ""}
                      </span>
                      {mayWrite ? (
                        <button
                          type="button"
                          title="Изтрий стаята"
                          disabled={isDeleting || isRoomLocked}
                          className="text-destructive hover:opacity-80 disabled:opacity-50"
                          onClick={() => handleDeleteRoom(room)}
                        >
                          ✕
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Explicit button rather than a click handler on the card:
                      the card already contains the delete-room ✕ and a remove
                      control per occupant, so a card-wide tap target would
                      have to guess which taps were meant for it. */}
                  {isPlacementTarget ? (
                    <Button
                      type="button"
                      size="sm"
                      className="mt-2 min-h-11 w-full"
                      disabled={isRoomLocked}
                      onClick={() =>
                        handleDrop(room, selectedParticipantId)
                      }
                    >
                      Настани тук
                    </Button>
                  ) : null}
                  {alreadyHere ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Вече е в тази стая.
                    </p>
                  ) : null}

                  <div className="mt-2 space-y-1">
                    {occupants.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        Изберете участник, после „Настани тук“ — или го
                        плъзнете.
                      </p>
                    ) : (
                      occupants.map((o) => {
                        const isPending =
                          pendingParticipantIds.has(o.registrationId) ||
                          isRoomLocked;
                        // Spec §4.4: name, gender badge, role badge, school
                        // line, per-occupant controls — all data the joined
                        // projection already carries (Task 11 finding #5), not
                        // a reduction; only the remove control shipped before.
                        const occupantRow = participantByRegistrationId.get(
                          o.registrationId,
                        );
                        return (
                          <div
                            key={o.registrationId}
                            className={`flex items-center justify-between gap-2 rounded bg-muted px-2 py-1 text-xs ${
                              isPending ? "opacity-50" : ""
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="truncate font-medium">
                                  {occupantRow?.participant?.name ?? "—"}
                                </span>
                                <span className="shrink-0 rounded-full bg-background px-1.5 py-0 text-[10px] text-muted-foreground">
                                  {genderLabel(
                                    occupantRow?.participant?.gender ?? null,
                                  )}
                                </span>
                                <span className="shrink-0 rounded-full bg-background px-1.5 py-0 text-[10px] text-muted-foreground">
                                  {occupantRow
                                    ? roleLabel(
                                        occupantRow.registration.participationRole,
                                      )
                                    : "—"}
                                </span>
                              </div>
                              {occupantRow?.school ? (
                                <div className="truncate text-[10px] text-muted-foreground">
                                  {occupantRow.school.name} -{" "}
                                  {occupantRow.school.settlement}
                                </div>
                              ) : null}
                              {occupantRow?.logistics.note ? (
                                <div className="break-words text-[10px] text-muted-foreground italic">
                                  {occupantRow.logistics.note}
                                </div>
                              ) : null}
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {occupantRow && participantSheets.mayManage ? (
                                <ActionsCell
                                  onView={() => participantSheets.view(occupantRow)}
                                  onEdit={() => participantSheets.edit(occupantRow)}
                                />
                              ) : null}
                              {mayWrite ? (
                                <button
                                  type="button"
                                  title="Премахни от стаята"
                                  disabled={isPending}
                                  className="shrink-0 text-destructive hover:opacity-80 disabled:opacity-50"
                                  onClick={() => removeOccupant(room, o.registrationId)}
                                >
                                  ✕
                                </button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </article>
              );
            })}

            {(board.data?.rooms ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Няма създадени стаи.</p>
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
