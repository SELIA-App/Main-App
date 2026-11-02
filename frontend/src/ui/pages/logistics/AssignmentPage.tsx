import { useMemo, useState } from "react";
import { Eye } from "lucide-react";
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

  const columns: ColumnDef<OperationalParticipantDto>[] = [
    {
      id: "select",
      header: () => (
        <Checkbox
          aria-label="Избери всички"
          checked={rows.length > 0 && rows.every((r) => selected.has(r.registration.id))}
          onCheckedChange={(checked) =>
            setSelected(
              checked ? new Set(rows.map((r) => r.registration.id)) : new Set(),
            )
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
        <OpsTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.registration.id}
          rowTint={(r) => (r.bus ? "" : "bg-destructive/10")}
        />
      </TooltipProvider>
      {participantSheets}
    </div>
  );
}
