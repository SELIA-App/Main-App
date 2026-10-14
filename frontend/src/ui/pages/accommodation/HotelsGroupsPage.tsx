import { useMemo, useState, type ComponentProps } from "react";
import {
  useBoard,
  useEventHotels,
  useMovePlacement,
  useOperationalParticipants,
  useUnplaceGroup,
} from "@/application/accommodation";
import { useMe } from "@/application/me";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type {
  HotelBoardDto,
  OperationalParticipantDto,
} from "@/core/entities/accommodation";
import { canManageAccommodation } from "@/ui/components/accommodation/scopes";
import { roleLabel } from "@/ui/components/accommodation/labels";
import { ParticipantChip } from "@/ui/components/accommodation/ParticipantChip";
import { MoveParticipantDialog } from "@/ui/components/accommodation/MoveParticipantDialog";
import {
  SplitGroupDialog,
  type SplitTarget,
} from "@/ui/components/accommodation/SplitGroupDialog";
import { useParticipantSheets } from "@/ui/components/accommodation/useParticipantSheets";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/ui/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";

/**
 * Legacy's hotel column: from `lg` up each column is one screen tall and
 * scrolls on its own, with the hotel's header pinned to its top, so the page
 * doesn't grow endlessly and the hotel name stays in view. Stacked on a phone
 * the columns stay plain sections of the page — no scroll inside a scroll.
 *
 * `relative` is load-bearing: the chips' `sr-only` labels are absolutely
 * positioned, and without a positioned scroll container they escape it and
 * stretch the page to the column's full, unscrolled height.
 */
const COLUMN =
  "relative rounded-lg border border-border bg-card lg:h-[calc(100vh-12rem)] lg:overflow-y-auto";
const COLUMN_HEADER =
  "flex flex-wrap items-center gap-2 border-b border-border bg-card px-3 py-2.5 lg:sticky lg:top-0 lg:z-10";

/** Детайли / Редактирай on every chip; absent without `manage:registrations`. */
type ChipActions = ComponentProps<typeof ParticipantChip>["actions"];

/**
 * A `HotelBoardDto` group member joined against the participants projection.
 *
 * The board endpoint gives us only `{ registrationId, participationRole }`
 * per member (Task 1 correction #2) — `row` is everything else (name, phone,
 * room, `willAttend`), looked up by `registrationId`. `undefined` when the
 * projection has no matching row, which renders as `—` everywhere below.
 */
interface BoardMember {
  registrationId: string;
  participationRole: string;
  row: OperationalParticipantDto | undefined;
}

/** A real event hotel the move menu may target — never a pseudo-entry. */
interface MoveTarget {
  id: string;
  name: string;
}

interface Pending {
  travelGroupId: string;
  groupName: string;
  /** `null`: out of its hotel, into `Без настаняване`. */
  toHotelId: string | null;
  toHotelName: string;
  roomsToClear: number;
}

const NO_HOTEL_COLUMN = "Без настаняване";

/**
 * `Хотели и групи` — a column per hotel, one card per travel group.
 *
 * Unlike the module's row-oriented screens, this one is a board: the layout
 * itself carries no per-row facts, so every displayed fact is joined in here
 * from two other sources (Task 1 correction — see the brief's callout):
 * - Hotel display names come from `useEventHotels`, matched by the join row's
 *   own id (`HotelBoardDto.eventHotelId` and `EventHotelSummary.id` are the
 *   same underlying `event_hotels` row — confirmed in
 *   `backend/src/app/accommodation/travelGroupFns.ts`'s `listHotelGroupsFn`,
 *   which builds the board directly off `eventHotelRepository.listByEvent`
 *   and sets `eventHotelId: eventHotel.id`). Matching on that id, not on the
 *   catalog `hotelId`, is what's actually unambiguous if an event ever has
 *   more than one row for the same physical hotel.
 * - Everything about a member (name, phone, room, `willAttend`) comes from
 *   `useOperationalParticipants`, joined by `registrationId`.
 *
 * The move menu's hotel targets come from `useEventHotels`, not from the
 * board's own hotel list, so only real event hotels are offered. A placed
 * group's menu also offers `Без настаняване`, which takes it out of its hotel
 * (`useUnplaceGroup`) rather than moving it.
 *
 * Scope: manage:accommodation, both for viewing the board and for moving a
 * group — the move control is gated on the same predicate for that reason.
 *
 * Spec §4.3 requires a column per hotel PLUS `Без настаняване` — the backend's
 * `board` (`GET .../accommodation/board`) is built strictly from PLACED
 * groups, so a group the placement engine hasn't (yet) put in a hotel appears
 * in no column of `board.data` at all. That is the exact failure the spec
 * calls out: before a placement run, or for any group the engine couldn't
 * place, hiding it here would look like it doesn't exist. `unplaced` (below)
 * is built instead from `useOperationalParticipants` (`hotel === null` rows),
 * which every group is present in regardless of placement — grouped by
 * `travelGroup`, same card shape as a real hotel's column.
 */
export function HotelsGroupsPage() {
  const { eventId } = useOperationalEvent();
  const board = useBoard(eventId);
  const eventHotels = useEventHotels(eventId);
  const participants = useOperationalParticipants(eventId);
  const me = useMe();
  const move = useMovePlacement(eventId);
  const unplace = useUnplaceGroup(eventId);
  const [pending, setPending] = useState<Pending | null>(null);
  const [splitting, setSplitting] = useState<SplitTarget | null>(null);
  const [movingRow, setMovingRow] = useState<OperationalParticipantDto | null>(
    null,
  );
  const mayMove = canManageAccommodation(me.data);
  const participantSheets = useParticipantSheets(eventId);
  const chipActions: ChipActions = participantSheets.mayManage
    ? { onView: participantSheets.view, onEdit: participantSheets.edit }
    : undefined;
  const onMoveParticipant = mayMove ? setMovingRow : undefined;

  const hotelNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of eventHotels.data ?? []) map.set(h.id, h.name);
    return map;
  }, [eventHotels.data]);

  const participantByRegistrationId = useMemo(() => {
    const map = new Map<string, OperationalParticipantDto>();
    for (const row of participants.data?.participants ?? []) {
      map.set(row.registration.id, row);
    }
    return map;
  }, [participants.data]);

  /**
   * `hotel === null` rows, split into:
   * - `groups`: rows with a real `travelGroup` — these have a
   *   `travelGroupId` `movePlacement` can act on, so they get the same
   *   move-to-hotel control as a real hotel's column (assigning a currently
   *   unplaced group to a hotel is exactly what that endpoint is for).
   * - `noGroup`: rows with `travelGroup === null` — there is no group id at
   *   all to pass `movePlacement`, so these render without a move control
   *   rather than one that could never call the API (checked against
   *   `useMovePlacement`'s required `travelGroupId` in
   *   `application/accommodation.ts` before wiring this).
   */
  const unplaced = useMemo(() => {
    const rows = participants.data?.participants ?? [];
    const byGroupId = new Map<
      string,
      { name: string; members: OperationalParticipantDto[] }
    >();
    const noGroup: OperationalParticipantDto[] = [];
    for (const r of rows) {
      if (r.hotel !== null) continue;
      if (r.travelGroup === null) {
        noGroup.push(r);
        continue;
      }
      const entry = byGroupId.get(r.travelGroup.id) ?? {
        name: r.travelGroup.name,
        members: [],
      };
      entry.members.push(r);
      byGroupId.set(r.travelGroup.id, entry);
    }
    const groups = [...byGroupId].map(([id, v]) => ({ id, ...v }));
    return { groups, noGroup };
  }, [participants.data]);

  if (board.isLoading || eventHotels.isLoading || participants.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  const hotels = board.data ?? [];
  // Real hotels only, and shaped down to just what the move menu needs — see
  // this component's doc comment for why this list, not `board`, backs it.
  const moveTargets: MoveTarget[] = (eventHotels.data ?? []).map((h) => ({
    id: h.id,
    name: h.name,
  }));

  return (
    <div>
      <PageTitle>Участници по хотели и групи</PageTitle>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        {hotels.map((h) => (
          <HotelColumn
            key={h.eventHotelId}
            hotel={h}
            hotelName={hotelNameById.get(h.eventHotelId) ?? h.hotelId}
            moveTargets={moveTargets}
            participantByRegistrationId={participantByRegistrationId}
            mayMove={mayMove}
            onRequestMove={setPending}
            onRequestSplit={setSplitting}
            chipActions={chipActions}
            onMoveParticipant={onMoveParticipant}
          />
        ))}

        {/* Spec §4.3: a column per hotel PLUS `Без настаняване` — see this
            page's doc comment for why this can't come from `board`. */}
        <UnplacedColumn
          groups={unplaced.groups}
          noGroup={unplaced.noGroup}
          moveTargets={moveTargets}
          mayMove={mayMove}
          onRequestMove={setPending}
          onRequestSplit={setSplitting}
          chipActions={chipActions}
          onMoveParticipant={onMoveParticipant}
        />
      </div>

      {participantSheets.sheets}

      <SplitGroupDialog
        eventId={eventId}
        target={splitting}
        hotels={moveTargets}
        onOpenChange={(open) => {
          if (!open) setSplitting(null);
        }}
      />

      <MoveParticipantDialog
        eventId={eventId}
        row={movingRow}
        rows={participants.data?.participants ?? []}
        onOpenChange={(open) => {
          if (!open) setMovingRow(null);
        }}
      />

      <AlertDialog
        open={pending !== null}
        onOpenChange={(o) => !o && setPending(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Преместване на група</AlertDialogTitle>
            <AlertDialogDescription>
              Сигурни ли сте, че искате да преместите{" "}
              <strong>{pending?.groupName}</strong> в{" "}
              <strong>{pending?.toHotelName}</strong>?
              {pending?.toHotelId === null ? (
                <span className="mt-2 block">
                  Следващото автоматично разпределение може да я настани
                  отново.
                </span>
              ) : null}
              {pending && pending.roomsToClear > 0 ? (
                <span className="mt-2 block font-medium text-destructive">
                  {pending.roomsToClear} настанявания в стаи ще бъдат
                  премахнати.
                </span>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отказ</AlertDialogCancel>
            {/* Disabled while the move is in flight: this is the module's one
                destructive action, and a double-click would fire a second PATCH
                that re-releases rooms already cleared. Matches ConfirmDialog's
                existing `disabled={loading}` convention. */}
            <AlertDialogAction
              disabled={move.isPending || unplace.isPending}
              onClick={() => {
                if (!pending) return;
                if (pending.toHotelId === null) {
                  unplace.mutate({ travelGroupId: pending.travelGroupId });
                } else {
                  move.mutate({
                    travelGroupId: pending.travelGroupId,
                    eventHotelId: pending.toHotelId,
                    pinned: true,
                  });
                }
                setPending(null);
              }}
            >
              Премести
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function HotelColumn({
  hotel,
  hotelName,
  moveTargets,
  participantByRegistrationId,
  mayMove,
  onRequestMove,
  onRequestSplit,
  chipActions,
  onMoveParticipant,
}: {
  hotel: HotelBoardDto;
  hotelName: string;
  moveTargets: MoveTarget[];
  participantByRegistrationId: Map<string, OperationalParticipantDto>;
  mayMove: boolean;
  onRequestMove: (p: Pending) => void;
  onRequestSplit: (t: SplitTarget) => void;
  chipActions: ChipActions;
  onMoveParticipant: ((row: OperationalParticipantDto) => void) | undefined;
}) {
  const participantCount = hotel.groups.reduce(
    (n, g) => n + g.members.length,
    0,
  );

  return (
    <section className={COLUMN}>
      <header className={COLUMN_HEADER}>
        <h2 className="font-semibold">{hotelName}</h2>
        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
          {hotel.groups.length} групи
        </span>
        <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success">
          {participantCount} участници
        </span>
        {hotel.capacity !== null ? (
          <span className="text-xs text-muted-foreground">
            от {hotel.capacity}
          </span>
        ) : null}
      </header>

      <div className="space-y-3 p-3">
        {hotel.groups.map(({ group, members: rawMembers }) => {
          const members: BoardMember[] = rawMembers.map((m) => ({
            registrationId: m.registrationId,
            participationRole: m.participationRole,
            row: participantByRegistrationId.get(m.registrationId),
          }));
          // Adults are listed by role above the member chips, as in legacy.
          const adults = members.filter(
            (m) => m.participationRole !== "student",
          );
          // The cost the confirmation dialog must show: derived from the
          // joined participants projection (the only source with room data —
          // the raw board member carries none at all), not a guess.
          const roomsToClear = members.filter((m) => m.row?.room != null)
            .length;
          // Only members the projection knows can be offered for a split.
          const splitMembers = members.flatMap((m) => (m.row ? [m.row] : []));

          return (
            <article
              key={group.id}
              className="rounded-md border border-border bg-background p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  Група {group.name} - ({members.length} участника)
                </h3>
                {mayMove ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      className="shrink-0 rounded p-1 text-muted-foreground hover:text-foreground"
                      title="Премести или раздели групата"
                    >
                      ⇄
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {moveTargets
                        .filter((t) => t.id !== hotel.eventHotelId)
                        .map((t) => (
                          <DropdownMenuItem
                            key={t.id}
                            onClick={() =>
                              onRequestMove({
                                travelGroupId: group.id,
                                groupName: group.name,
                                toHotelId: t.id,
                                toHotelName: t.name,
                                roomsToClear,
                              })
                            }
                          >
                            {t.name}
                          </DropdownMenuItem>
                        ))}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() =>
                          onRequestMove({
                            travelGroupId: group.id,
                            groupName: group.name,
                            toHotelId: null,
                            toHotelName: NO_HOTEL_COLUMN,
                            roomsToClear,
                          })
                        }
                      >
                        {NO_HOTEL_COLUMN}
                      </DropdownMenuItem>
                      {splitMembers.length > 1 ? (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() =>
                              onRequestSplit({
                                travelGroupId: group.id,
                                name: group.name,
                                eventHotelId: hotel.eventHotelId,
                                members: splitMembers,
                              })
                            }
                          >
                            Раздели групата…
                          </DropdownMenuItem>
                        </>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </div>

              {adults.length > 0 ? (
                <dl className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                  {adults.map((a) => (
                    <div key={a.registrationId}>
                      <span className="font-medium">
                        {roleLabel(a.participationRole)}:
                      </span>{" "}
                      {a.row?.participant?.name ?? "—"}
                      {a.row?.participant?.phone
                        ? ` (${a.row.participant.phone})`
                        : ""}
                    </div>
                  ))}
                </dl>
              ) : null}

              <div className="mt-2 flex flex-wrap gap-1">
                {members.map((m) => (
                  <ParticipantChip
                    key={m.registrationId}
                    row={m.row}
                    actions={chipActions}
                    onMove={onMoveParticipant}
                  />
                ))}
              </div>
            </article>
          );
        })}

        {hotel.groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">Няма групи.</p>
        ) : null}
      </div>
    </section>
  );
}

/**
 * `Без настаняване` — the column spec §4.3 requires alongside every hotel's
 * column, so a group the placement engine hasn't (yet) placed is never simply
 * absent from the board. See this file's module doc comment for why it's
 * built from `useOperationalParticipants` rather than `board`.
 *
 * Unlike `HotelColumn`, rows here already ARE full `OperationalParticipantDto`
 * (no board-member join needed — there is no separate "unplaced board"
 * endpoint, this is the same participants projection every other screen
 * reads), so there's no `row: undefined` case to fall back on.
 */
function UnplacedColumn({
  groups,
  noGroup,
  moveTargets,
  mayMove,
  onRequestMove,
  onRequestSplit,
  chipActions,
  onMoveParticipant,
}: {
  groups: { id: string; name: string; members: OperationalParticipantDto[] }[];
  noGroup: OperationalParticipantDto[];
  moveTargets: MoveTarget[];
  mayMove: boolean;
  onRequestMove: (p: Pending) => void;
  onRequestSplit: (t: SplitTarget) => void;
  chipActions: ChipActions;
  onMoveParticipant: ((row: OperationalParticipantDto) => void) | undefined;
}) {
  const participantCount =
    groups.reduce((n, g) => n + g.members.length, 0) + noGroup.length;

  return (
    <section className={COLUMN}>
      <header className={COLUMN_HEADER}>
        <h2 className="font-semibold">{NO_HOTEL_COLUMN}</h2>
        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
          {groups.length} групи
        </span>
        <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success">
          {participantCount} участници
        </span>
      </header>

      <div className="space-y-3 p-3">
        {groups.map((g) => {
          const adults = g.members.filter(
            (m) => m.registration.participationRole !== "student",
          );
          // These rows have no room by construction (hotel === null), so
          // there is nothing to clear — unlike HotelColumn, this is always 0,
          // computed the same way for consistency rather than hardcoded.
          const roomsToClear = g.members.filter((m) => m.room != null).length;

          return (
            <article
              key={g.id}
              className="rounded-md border border-border bg-background p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  Група {g.name} - ({g.members.length} участника)
                </h3>
                {mayMove ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      className="shrink-0 rounded p-1 text-muted-foreground hover:text-foreground"
                      title="Настани в хотел или раздели групата"
                    >
                      ⇄
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {moveTargets.map((t) => (
                        <DropdownMenuItem
                          key={t.id}
                          onClick={() =>
                            onRequestMove({
                              travelGroupId: g.id,
                              groupName: g.name,
                              toHotelId: t.id,
                              toHotelName: t.name,
                              roomsToClear,
                            })
                          }
                        >
                          {t.name}
                        </DropdownMenuItem>
                      ))}
                      {g.members.length > 1 ? (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() =>
                              onRequestSplit({
                                travelGroupId: g.id,
                                name: g.name,
                                eventHotelId: null,
                                members: g.members,
                              })
                            }
                          >
                            Раздели групата…
                          </DropdownMenuItem>
                        </>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </div>

              {adults.length > 0 ? (
                <dl className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                  {adults.map((a) => (
                    <div key={a.registration.id}>
                      <span className="font-medium">
                        {roleLabel(a.registration.participationRole)}:
                      </span>{" "}
                      {a.participant?.name ?? "—"}
                      {a.participant?.phone ? ` (${a.participant.phone})` : ""}
                    </div>
                  ))}
                </dl>
              ) : null}

              <div className="mt-2 flex flex-wrap gap-1">
                {g.members.map((m) => (
                  <ParticipantChip
                    key={m.registration.id}
                    row={m}
                    actions={chipActions}
                    onMove={onMoveParticipant}
                  />
                ))}
              </div>
            </article>
          );
        })}

        {noGroup.length > 0 ? (
          <article className="rounded-md border border-dashed border-border bg-background p-3">
            <h3 className="text-sm font-semibold">
              Без пътна група ({noGroup.length})
            </h3>
            {/* No move control here: `movePlacement` (application/accommodation.ts)
                requires a real `travelGroupId`, and these rows have
                `travelGroup === null` — there is no group id the endpoint
                could ever be called with, so offering a control here would be
                one that can never actually call the API. Read-only by
                construction, not by omission. */}
            <div className="mt-2 flex flex-wrap gap-1">
              {noGroup.map((m) => (
                <ParticipantChip
                  key={m.registration.id}
                  row={m}
                  actions={chipActions}
                  onMove={onMoveParticipant}
                />
              ))}
            </div>
          </article>
        ) : null}

        {groups.length === 0 && noGroup.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Всички са настанени.
          </p>
        ) : null}
      </div>
    </section>
  );
}
