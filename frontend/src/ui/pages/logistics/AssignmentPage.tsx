import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Eye } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import {
  useAssignBus,
  useEventBuses,
  useOperationalParticipants,
} from "@/application/accommodation";
import { useMe } from "@/application/me";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import { useTransportOptions } from "@/application/transportOptions";
import { TRANSPORT_ROUTE_LABELS } from "@/core/entities";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { FilterBar } from "@/ui/components/accommodation/FilterBar";
import { KpiChips } from "@/ui/components/accommodation/KpiChips";
import { OpsTable } from "@/ui/components/accommodation/OpsTable";
import { canManageAccommodation } from "@/ui/components/accommodation/scopes";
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
import { applyFilters, countActiveFilters, type OpsFilters } from "@/ui/lib/filtering";

/** The `<select>` value for "no coach". */
const NO_COACH = "none";

/** How the travellers are split into tables; `missing` names the rest. */
const GROUP_BY = {
  route: { label: "Маршрут", missing: "Без маршрут" },
  choice: { label: "Избор при регистрация", missing: "Без избор" },
  school: { label: "Училище", missing: "Без училище" },
  none: { label: "Без групиране", missing: "" },
} as const;
type GroupBy = keyof typeof GROUP_BY;

const bgCollator = new Intl.Collator("bg");

const selectClass =
  "rounded-md border border-input bg-background px-2 py-2 text-sm";

/**
 * `Разпределение` (`logistics:admin`): everyone wanting organised transport
 * with their coach. One person or a selection is moved by hand (a pinned
 * assignment the next placement run keeps); the automatic proposal is made by
 * the accommodation placement run.
 */
export function AssignmentPage() {
  const { eventId, eventSlug } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const buses = useEventBuses(eventId);
  const assign = useAssignBus(eventId);
  const me = useMe();
  const transportOptions = useTransportOptions(eventId);
  const [filters, setFilters] = useState<OpsFilters>({});
  const [withoutCoach, setWithoutCoach] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [target, setTarget] = useState("");
  const [groupBy, setGroupBy] = useState<GroupBy>("route");
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());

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

  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const { sheets: participantSheets, openCard } = useParticipantActionsColumn(eventId);

  // Columns for one group's table; its select-all covers just that group.
  const columnsFor = (
    groupRows: OperationalParticipantDto[],
  ): ColumnDef<OperationalParticipantDto>[] => [
    {
      id: "select",
      header: () => (
        <Checkbox
          aria-label="Избери всички"
          checked={
            groupRows.length > 0 &&
            groupRows.every((r) => selected.has(r.registration.id))
          }
          onCheckedChange={(checked) =>
            setSelected((prev) => {
              const next = new Set(prev);
              for (const r of groupRows) {
                if (checked) next.add(r.registration.id);
                else next.delete(r.registration.id);
              }
              return next;
            })
          }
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
      header: "ID",
      accessorFn: (r) => r.registration.code,
      size: 80,
    },
    {
      header: "ИМЕНА",
      accessorFn: (r) => r.participant?.name ?? null,
      cell: ({ row }) => row.original.participant?.name ?? "—",
    },
    {
      header: "УЧИЛИЩЕ",
      accessorFn: (r) => r.school?.name ?? null,
      cell: ({ row }) => row.original.school?.name ?? "—",
    },
    {
      header: "ГРАД",
      accessorFn: (r) => r.school?.settlement ?? null,
      cell: ({ row }) => row.original.school?.settlement ?? "—",
    },
    {
      header: "МАРШРУТ",
      accessorFn: (r) => r.registration.transportationType,
      cell: ({ row }) => {
        const type = row.original.registration.transportationType;
        return type && type !== "personal" ? TRANSPORT_ROUTE_LABELS[type] : "—";
      },
    },
    {
      header: "ИЗБОР ПРИ РЕГИСТРАЦИЯ",
      accessorFn: answersOf,
      cell: ({ getValue }) => getValue<string | null>() ?? "—",
    },
    {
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
      size: 80,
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

  // The tables shown under the chosen grouping.
  const sections = (() => {
    const keyOf = (r: OperationalParticipantDto): string | null => {
      const type = r.registration.transportationType;
      const route = type && type !== "personal" ? TRANSPORT_ROUTE_LABELS[type] : null;
      switch (groupBy) {
        case "route":
          return route;
        case "choice": {
          const answer = answersOf(r);
          return answer ? `${route ?? "—"} · ${answer}` : null;
        }
        case "school":
          return r.school
            ? [r.school.name, r.school.settlement].filter(Boolean).join(", ")
            : null;
        case "none":
          return "";
      }
    };
    const map = new Map<string | null, OperationalParticipantDto[]>();
    for (const r of rows) {
      const key = keyOf(r);
      map.set(key, [...(map.get(key) ?? []), r]);
    }
    // Named groups alphabetically, the ungrouped ones last.
    return [...map.entries()]
      .toSorted(([a], [b]) =>
        a === null ? 1 : b === null ? -1 : bgCollator.compare(a, b),
      )
      .map(([key, groupRows]) => ({
        id: key ?? "__none",
        name: key ?? GROUP_BY[groupBy].missing,
        rows: groupRows,
        unassigned: groupRows.filter((r) => !r.bus).length,
      }));
  })();

  const toggleGroup = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (view.isLoading || buses.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>Разпределение</PageTitle>
        {canManageAccommodation(me.data) ? (
          <Button asChild variant="secondary">
            <Link
              to="/accommodation/$eventSlug/hotels-groups"
              params={{ eventSlug }}
            >
              Автоматично разпределение (настаняване)
            </Link>
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">
            Автоматичното предложение се прави от разпределението в
            настаняването.
          </p>
        )}
      </div>

      <div className="mt-3">
        <KpiChips
          chips={[
            { count: travelling.length - unassigned, label: "с автобус" },
            {
              count: unassigned,
              label: "без автобус",
              tone: "bg-destructive/15 text-destructive",
            },
          ]}
        />
      </div>

      <FilterBar
        activeFilterCount={countActiveFilters(filters) + (withoutCoach ? 1 : 0)}
        search={filters.search ?? ""}
        searchPlaceholder="Търси..."
        onSearchChange={(search) => setFilters((f) => ({ ...f, search }))}
        onClear={() => {
          setFilters({});
          setWithoutCoach(false);
        }}
      >
        <select
          className={selectClass}
          value={filters.busId ?? ""}
          onChange={(e) =>
            setFilters((f) => ({ ...f, busId: e.target.value || undefined }))
          }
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
            onChange={(e) => {
              setGroupBy(e.target.value as GroupBy);
              setCollapsed(new Set());
            }}
          >
            {(Object.keys(GROUP_BY) as GroupBy[]).map((key) => (
              <option key={key} value={key}>
                {GROUP_BY[key].label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={withoutCoach}
            onCheckedChange={(checked) => setWithoutCoach(Boolean(checked))}
          />
          Само без автобус
        </label>
      </FilterBar>

      {selected.size > 0 ? (
        <div className="my-3 flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 p-2 text-sm">
          <span>Избрани: {selected.size}</span>
          <select
            className={selectClass}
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
            disabled={!target || assign.isPending}
            onClick={() => move([...selected], target)}
          >
            Премести
          </Button>
        </div>
      ) : null}

      <TooltipProvider>
        {groupBy === "none" || rows.length === 0 ? (
          <OpsTable
            columns={columnsFor(rows)}
            rows={rows}
            rowKey={(r) => r.registration.id}
            rowTint={(r) => (r.bus ? "" : "bg-destructive/10")}
          />
        ) : (
          <div className="space-y-4">
            {sections.map((section) => (
              <section key={section.id} className="space-y-2">
                <button
                  type="button"
                  onClick={() => toggleGroup(section.id)}
                  aria-expanded={!collapsed.has(section.id)}
                  className="flex min-h-11 w-full flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/70 px-3 py-2 text-left text-sm font-semibold"
                >
                  {collapsed.has(section.id) ? (
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                  )}
                  <span>{section.name}</span>
                  <Badge variant="neutral">{section.rows.length}</Badge>
                  {section.unassigned > 0 ? (
                    <Badge variant="destructive-outline">
                      {section.unassigned} без автобус
                    </Badge>
                  ) : null}
                </button>
                {collapsed.has(section.id) ? null : (
                  <OpsTable
                    columns={columnsFor(section.rows)}
                    rows={section.rows}
                    rowKey={(r) => r.registration.id}
                    rowTint={(r) => (r.bus ? "" : "bg-destructive/10")}
                  />
                )}
              </section>
            ))}
          </div>
        )}
      </TooltipProvider>
      {participantSheets}
    </div>
  );
}
