import { useMemo, useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Eye } from "lucide-react";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import {
  useAssignBus,
  useEventBuses,
  useOperationalParticipants,
  useSetBoarding,
  useMarkNotBoardedMany,
} from "@/application/accommodation";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import { useTransportOptions } from "@/application/transportOptions";
import { TRANSPORT_ROUTE_LABELS } from "@/core/entities";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { FilterBar } from "@/ui/components/accommodation/FilterBar";
import { KpiChips } from "@/ui/components/accommodation/KpiChips";
import {
  OpsTable,
  type OpsTableGroups,
} from "@/ui/components/accommodation/OpsTable";
import { useParticipantActionsColumn } from "@/ui/components/accommodation/useParticipantActionsColumn";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/ui/components/ui/tooltip";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { PageTitle } from "@/ui/components/ui/typography";
import {
  GROUP_BY_KEYS,
  DEFAULT_SORT_BY,
  SORT_KEYS,
  inOtherCoach,
  patchAssignmentSearch,
  type AssignmentSearch,
  type GroupBy,
  type SortKey,
} from "@/ui/lib/assignmentSearch";
import { applyFilters, countActiveFilters, type OpsFilters } from "@/ui/lib/filtering";

/** The group key of travellers with nothing to group by. */
const MISSING = "__none";

/** The `<select>` value for "no coach". */
const NO_COACH = "none";

/**
 * The most a selection may change at once: the backend's limit, which keeps
 * the whole list in the change history.
 */
const MAX_SELECTION = 400;

/** The `<select>` values of the boarding status. */
const BOARDED = "boarded";
const NOT_BOARDED = "notBoarded";

/** How the travellers are grouped in the table; `missing` names the rest. */
const GROUP_BY: Record<GroupBy, { label: string; missing: string }> = {
  route: { label: "Маршрут", missing: "Без маршрут" },
  choice: { label: "Избор при регистрация", missing: "Без избор" },
  routeChoice: { label: "Маршрут + избор", missing: "Без маршрут" },
  school: { label: "Училище", missing: "Без училище" },
  none: { label: "Без групиране", missing: "" },
};

/** The sort's choices; each key is also its column's id. */
const SORT_LABELS: Record<SortKey, string> = {
  code: "ID",
  name: "Имена",
  school: "Училище",
  city: "Град",
  route: "Маршрут",
  status: "Статус",
  bus: "Автобус",
};

const bgCollator = new Intl.Collator("bg");

const selectClass =
  "rounded-md border border-input bg-background px-2 py-2 text-sm";

/**
 * `Разпределение` (`logistics:admin`): everyone wanting organised transport
 * with their coach. One person or a selection is moved by hand (a pinned
 * assignment the next placement run keeps); the automatic proposal is made by
 * the accommodation placement run. The boarding status („Качил се“ / „Не се е
 * качил“) is set here too, one by one or for the whole selection. The filters
 * the grouping and the sort (within each group) live in the URL, so a view
 * can be shared.
 */
export function AssignmentPage() {
  const { eventId } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const buses = useEventBuses(eventId);
  const assign = useAssignBus(eventId);
  const transportOptions = useTransportOptions(eventId);
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as AssignmentSearch;
  const updateSearch = (patch: Partial<AssignmentSearch>) =>
    void navigate({
      to: ".",
      search: patchAssignmentSearch(search, patch),
      replace: true,
    });
  const filters = useMemo<OpsFilters>(
    () => ({ search: search.search, busId: search.busId }),
    [search.search, search.busId],
  );
  const withoutCoach = search.withoutCoach ?? false;
  const groupBy = search.groupBy ?? "routeChoice";
  // Only a grouping has a majority coach to tell the others from.
  const mixedBuses = groupBy !== "none" && (search.mixedBuses ?? false);
  const sortBy = search.sortBy ?? DEFAULT_SORT_BY;
  const sorting: SortingState = [{ id: sortBy, desc: search.sortDesc ?? false }];
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [target, setTarget] = useState("");
  const setBoarding = useSetBoarding(eventId);
  const markNotBoardedMany = useMarkNotBoardedMany(eventId);
  const [pendingBoarding, setPendingBoarding] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [confirmUnboard, setConfirmUnboard] = useState(false);

  const travelling = useMemo(
    () =>
      (view.data?.participants ?? []).filter(
        (p) =>
          p.registration.transportationType !== null &&
          p.registration.transportationType !== "personal",
      ),
    [view.data],
  );
  const rows = useMemo(
    () =>
      applyFilters(travelling, filters).filter((p) => !withoutCoach || !p.bus),
    [travelling, filters, withoutCoach],
  );
  const unassigned = travelling.filter((p) => !p.bus).length;

  // What each traveller picked on the form for their route's questions (e.g.
  // which departure from Plovdiv), in the questions' order. A route with one
  // question shows just the answer.
  const answersOf = (r: OperationalParticipantDto): string | null => {
    const picked = r.registration.transportationOptions ?? {};
    const groups = (transportOptions.data ?? [])
      .filter((g) => g.transportationType === r.registration.transportationType)
      .toSorted((a, b) => a.sortOrder - b.sortOrder);
    const answered = groups.filter((g) => picked[g.id]);
    if (answered.length === 0) return null;
    return groups.length === 1
      ? picked[answered[0]!.id]!
      : answered.map((g) => `${g.label}: ${picked[g.id]}`).join("; ");
  };

  const move = (registrationIds: string[], value: string) =>
    assign.mutate(
      { registrationIds, busId: value === NO_COACH ? null : value },
      { onSuccess: () => setSelected(new Set()) },
    );

  // One person's status goes through the selection's request too; only
  // „Качил се“ has none (a selection is never marked aboard at once).
  const setBoardedOne = (registrationId: string, boarded: boolean) => {
    setPendingBoarding((prev) => new Set(prev).add(registrationId));
    const onSettled = () =>
      setPendingBoarding((prev) => {
        const next = new Set(prev);
        next.delete(registrationId);
        return next;
      });
    if (boarded) setBoarding.mutate({ registrationId, boarded }, { onSettled });
    else markNotBoardedMany.mutate({ registrationIds: [registrationId] }, { onSettled });
  };

  // Of the selection, those marked aboard: the only ones „Не се е качил“ changes.
  const selectedBoarded = travelling.filter(
    (p) => selected.has(p.registration.id) && p.logistics.boardedAt !== null,
  );

  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const { sheets: participantSheets, openCard } = useParticipantActionsColumn(eventId, {
    callModule: "logistics",
  });

  // Ticks or clears all of `of` at once (the table's or one group's).
  const selectAll = (of: OperationalParticipantDto[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const r of of) {
        if (on) next.add(r.registration.id);
        else next.delete(r.registration.id);
      }
      return next;
    });
  const allSelected = (of: OperationalParticipantDto[]) =>
    of.length > 0 && of.every((r) => selected.has(r.registration.id));

  const columns: ColumnDef<OperationalParticipantDto>[] = [
    {
      id: "select",
      header: () => (
        <Checkbox
          aria-label="Избери всички"
          checked={allSelected(rows)}
          onCheckedChange={(checked) => selectAll(rows, Boolean(checked))}
        />
      ),
      size: 48,
      cell: ({ row }) => (
        <Checkbox
          aria-label="Избери"
          checked={selected.has(row.original.registration.id)}
          onCheckedChange={(checked) =>
            toggle(row.original.registration.id, Boolean(checked))
          }
        />
      ),
    },
    {
      id: "code",
      header: "ID",
      accessorFn: (r) => r.registration.code,
      size: 80,
    },
    {
      id: "name",
      header: "ИМЕНА",
      accessorFn: (r) => r.participant?.name ?? null,
      cell: ({ row }) => row.original.participant?.name ?? "—",
    },
    {
      id: "school",
      header: "УЧИЛИЩЕ",
      accessorFn: (r) => r.school?.name ?? null,
      cell: ({ row }) => row.original.school?.name ?? "—",
    },
    {
      id: "city",
      header: "ГРАД",
      accessorFn: (r) => r.school?.settlement ?? null,
      cell: ({ row }) => row.original.school?.settlement ?? "—",
    },
    {
      id: "route",
      header: "МАРШРУТ",
      accessorFn: (r) => r.registration.transportationType,
      // The header and its sort arrow on one line.
      size: 115,
      // The route, and below it what they picked on the registration form.
      cell: ({ row }) => {
        const type = row.original.registration.transportationType;
        const answers = answersOf(row.original);
        return (
          <div>
            <div>{type && type !== "personal" ? TRANSPORT_ROUTE_LABELS[type] : "—"}</div>
            {answers ? (
              <div className="text-xs text-muted-foreground">{answers}</div>
            ) : null}
          </div>
        );
      },
    },
    {
      id: "status",
      header: "СТАТУС",
      accessorFn: (r) => r.logistics.boardedAt !== null,
      size: 150,
      cell: ({ row }) => {
        const boarded = row.original.logistics.boardedAt !== null;
        return (
          <select
            aria-label="Статус"
            className={selectClass}
            value={boarded ? BOARDED : NOT_BOARDED}
            disabled={
              markNotBoardedMany.isPending ||
              pendingBoarding.has(row.original.registration.id)
            }
            onChange={(e) =>
              setBoardedOne(row.original.registration.id, e.target.value === BOARDED)
            }
          >
            <option value={BOARDED}>Качил се</option>
            <option value={NOT_BOARDED}>Не се е качил</option>
          </select>
        );
      },
    },
    {
      id: "bus",
      header: "АВТОБУС",
      accessorFn: (r) => r.bus?.name ?? null,
      size: 200,
      cell: ({ row }) => (
        <select
          className={selectClass}
          value={row.original.bus?.id ?? NO_COACH}
          disabled={assign.isPending}
          onChange={(e) => move([row.original.registration.id], e.target.value)}
        >
          <option value={NO_COACH}>Без автобус</option>
          {(buses.data ?? []).map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      ),
    },
    {
      id: "actions",
      header: "ДЕЙСТВИЯ",
      // Room for the header on one line.
      size: 110,
      enableSorting: false,
      cell: ({ row }) => (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Детайли"
              onClick={() => openCard(row.original)}
            >
              <Eye />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Детайли</TooltipContent>
        </Tooltip>
      ),
    },
  ];

  const groupKeyOf = (r: OperationalParticipantDto): string => {
    const type = r.registration.transportationType;
    const route = type && type !== "personal" ? TRANSPORT_ROUTE_LABELS[type] : null;
    switch (groupBy) {
      case "route":
        return route ?? MISSING;
      case "choice":
        return answersOf(r) ?? MISSING;
      case "routeChoice": {
        const answer = answersOf(r);
        // Without a choice the group is the route alone.
        if (!route) return MISSING;
        return answer ? `${route} · ${answer}` : route;
      }
      case "school":
        return r.school
          ? [r.school.name, r.school.settlement].filter(Boolean).join(", ")
          : MISSING;
      case "none":
        return "";
    }
  };
  // Named groups alphabetically, the ungrouped ones last.
  const groupOrder = [...new Set(rows.map(groupKeyOf))].toSorted((a, b) =>
    a === MISSING ? 1 : b === MISSING ? -1 : bgCollator.compare(a, b),
  );
  // In each group, those in another coach than most of the group.
  const inOtherCoachIds = new Set<string>();
  if (mixedBuses) {
    for (const key of groupOrder) {
      const groupRows = rows.filter((r) => groupKeyOf(r) === key);
      for (const r of inOtherCoach(groupRows, (p) => p.bus, bgCollator)) {
        inOtherCoachIds.add(r.registration.id);
      }
    }
  }
  const groups: OpsTableGroups<OperationalParticipantDto> | undefined =
    groupBy === "none"
      ? undefined
      : {
          keyOf: groupKeyOf,
          order: groupOrder,
          label: (key) => (key === MISSING ? GROUP_BY[groupBy].missing : key),
          extra: (_key, groupRows) => {
            const unassignedInGroup = groupRows.filter((r) => !r.bus).length;
            const otherCoachInGroup = groupRows.filter((r) =>
              inOtherCoachIds.has(r.registration.id),
            ).length;
            return (
              <>
                <Badge variant="neutral">{groupRows.length}</Badge>
                {unassignedInGroup > 0 ? (
                  <Badge variant="destructive-outline">
                    {unassignedInGroup} без автобус
                  </Badge>
                ) : null}
                {otherCoachInGroup > 0 ? (
                  <Badge variant="yellow">
                    {otherCoachInGroup} различни
                  </Badge>
                ) : null}
                <label className="ml-2 inline-flex items-center gap-1.5 font-normal text-muted-foreground">
                  <Checkbox
                    checked={allSelected(groupRows)}
                    onCheckedChange={(checked) =>
                      selectAll(groupRows, Boolean(checked))
                    }
                  />
                  Избери групата
                </label>
              </>
            );
          },
        };

  if (view.isLoading || buses.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <div>
      <PageTitle>Разпределение</PageTitle>

      <div className="mt-3">
        <KpiChips
          chips={[
            { count: travelling.length - unassigned, label: "с автобус" },
            {
              count: unassigned,
              label: "без автобус",
              tone: "bg-destructive/15 text-destructive",
            },
            // Of those shown, how many „Оцвети различните по група“ colours.
            ...(mixedBuses
              ? [
                  {
                    count: inOtherCoachIds.size,
                    label: "различни по група",
                    tone: "bg-yellow-400/20 text-yellow-900 dark:bg-yellow-400/15 dark:text-yellow-300",
                  },
                ]
              : []),
          ]}
        />
      </div>

      <FilterBar
        activeFilterCount={countActiveFilters(filters) + (withoutCoach ? 1 : 0)}
        search={filters.search ?? ""}
        searchPlaceholder="Търси..."
        onSearchChange={(text) => updateSearch({ search: text })}
        onClear={() =>
          updateSearch({ search: undefined, busId: undefined, withoutCoach: undefined })
        }
      >
        <select
          className={selectClass}
          value={filters.busId ?? ""}
          onChange={(e) => updateSearch({ busId: e.target.value || undefined })}
        >
          <option value="">Всички автобуси</option>
          {(buses.data ?? []).map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          Групиране:
          <select
            className={selectClass}
            value={groupBy}
            onChange={(e) => updateSearch({ groupBy: e.target.value as GroupBy })}
          >
            {GROUP_BY_KEYS.map((key) => (
              <option key={key} value={key}>
                {GROUP_BY[key].label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            Сортиране:
            <select
              className={selectClass}
              value={sortBy}
              onChange={(e) =>
                updateSearch({
                  sortBy: e.target.value as SortKey,
                  // Another column starts ascending.
                  sortDesc: undefined,
                })
              }
            >
              {SORT_KEYS.map((key) => (
                <option key={key} value={key}>
                  {SORT_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={search.sortDesc ? "Сортирай възходящо" : "Сортирай низходящо"}
            onClick={() => updateSearch({ sortDesc: !search.sortDesc })}
          >
            {search.sortDesc ? <ArrowDown /> : <ArrowUp />}
          </Button>
        </div>
        {/* One cell of the bar's grid, so the two ticks sit side by side. */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={withoutCoach}
              onCheckedChange={(checked) => updateSearch({ withoutCoach: Boolean(checked) })}
            />
            Само без автобус
          </label>
          <label
            className={`flex items-center gap-2 text-sm ${groupBy === "none" ? "text-muted-foreground" : ""}`}
          >
            <Checkbox
              checked={mixedBuses}
              disabled={groupBy === "none"}
              onCheckedChange={(checked) => updateSearch({ mixedBuses: Boolean(checked) })}
            />
            Оцвети различните по група
          </label>
        </div>
      </FilterBar>

      {selected.size > 0 ? (
        <div className="my-3 flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 p-2 text-sm">
          <span>Избрани: {selected.size}</span>
          <select
            className={`${selectClass} min-w-72 shrink-0`}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="">Премести в…</option>
            <option value={NO_COACH}>Без автобус</option>
            {(buses.data ?? []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            disabled={!target || assign.isPending || selected.size > MAX_SELECTION}
            onClick={() => move([...selected], target)}
          >
            Премести
          </Button>
          <Button size="sm" variant="outline" onClick={() => setSelected(new Set())}>
            Изчисти избраните
          </Button>
          {selected.size > MAX_SELECTION ? (
            <span className="text-destructive">
              Изберете най-много {MAX_SELECTION} участници наведнъж.
            </span>
          ) : null}
          <Button
            size="sm"
            variant="destructive"
            className="ml-auto"
            disabled={
              selectedBoarded.length === 0 ||
              selected.size > MAX_SELECTION ||
              markNotBoardedMany.isPending
            }
            onClick={() => setConfirmUnboard(true)}
          >
            Отбележи като некачени
          </Button>
        </div>
      ) : null}

      <TooltipProvider>
        <OpsTable
          // A new grouping starts with every group open.
          key={groupBy}
          columns={columns}
          rows={rows}
          rowKey={(r) => r.registration.id}
          // „Оцвети различните по група“ shows only its own colour.
          rowTint={(r) =>
            mixedBuses
              ? inOtherCoachIds.has(r.registration.id)
                ? "bg-yellow-400/20 dark:bg-yellow-400/15"
                : ""
              : r.bus
                ? ""
                : "bg-destructive/10"
          }
          groups={groups}
          // The headers sort too; the URL keeps one column, and a cleared
          // sort is the default by name again.
          sorting={sorting}
          onSortingChange={([first]) =>
            updateSearch({
              sortBy: SORT_KEYS.find((key) => key === first?.id),
              sortDesc: first?.desc,
            })
          }
          fitToViewport
        />
      </TooltipProvider>
      {participantSheets}
      <ConfirmDialog
        open={confirmUnboard}
        onOpenChange={setConfirmUnboard}
        title="Да се отбележат ли като некачени?"
        description={`${selectedBoarded.length} от избраните ${selected.size} са отбелязани като качени. Те ще бъдат отбелязани като „Не се е качил“; автобусът им остава същият.`}
        confirmLabel="Отбележи като некачени"
        loading={markNotBoardedMany.isPending}
        onConfirm={() =>
          markNotBoardedMany.mutate(
            {
              registrationIds: selectedBoarded.map((p) => p.registration.id),
            },
            {
              onSuccess: () => {
                setConfirmUnboard(false);
                setSelected(new Set());
              },
            },
          )
        }
      />
    </div>
  );
}
