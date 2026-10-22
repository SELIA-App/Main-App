import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  useOperationalParticipants,
  useSetArrivalStatus,
  useEventHotels,
  useBuses,
} from "@/application/accommodation";
import { useMe } from "@/application/me";
import { useCategories } from "@/application/events";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type {
  ArrivalStatus,
  OperationalParticipantDto,
} from "@/core/entities/accommodation";
import { FilterBar } from "@/ui/components/accommodation/FilterBar";
import { KpiChips } from "@/ui/components/accommodation/KpiChips";
import { OpsTable } from "@/ui/components/accommodation/OpsTable";
import { PhoneCell } from "@/ui/components/accommodation/PhoneCell";
import {
  ARRIVAL_ROW_TINT,
  ARRIVAL_STATUS_LABELS,
} from "@/ui/components/accommodation/labels";
import { canManageArrivals } from "@/ui/components/accommodation/scopes";
import { useParticipantActionsColumn } from "@/ui/components/accommodation/useParticipantActionsColumn";
import { NO_HOTEL, applyFilters, countActiveFilters, type OpsFilters } from "@/ui/lib/filtering";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";

const STATUSES: ArrivalStatus[] = [
  "not_boarded",
  "boarded",
  "arrived",
  "not_coming",
];

/** `Регистратура` — the arrivals desk. Scope: accommodation:arrivals. */
export function RegistryPage() {
  const { eventId } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const hotels = useEventHotels(eventId);
  // useBuses is itself scope-aware (admin gets the authoritative
  // GET .../buses; everyone else gets coaches derived from the participants
  // projection) — see its doc comment in application/accommodation.ts. The
  // coach filter below can therefore render unconditionally for every role.
  const buses = useBuses(eventId);
  const categories = useCategories(eventId);
  const setStatus = useSetArrivalStatus(eventId);
  const me = useMe();
  // `POST …/arrival` requires `accommodation:arrivals` exactly
  // (accommodation-ops-routes.ts) — gate the СТАТУС dropdown on it directly
  // (Task 11 finding #2), not on however the operator reached this page, so a
  // bookmarked URL renders it disabled rather than live-and-403ing.
  const mayWrite = canManageArrivals(me.data);
  const [filters, setFilters] = useState<OpsFilters>({});
  // Per-row in-flight tracking for the СТАТУС dropdown. `setStatus` is one
  // `useMutation()` instance shared by every row's cell — `setStatus.isPending`
  // alone would disable ALL ~600 dropdowns while any single write is in
  // flight. Different rows are different resources, so concurrent writes on
  // different rows are fine; only the row actually being written should
  // disable while its POST is out.
  const [pendingRowIds, setPendingRowIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  // `withNote`: the admissioner desk may read/write the staff-only note too
  // (`accommodation:arrivals` is in `PATCH …/note`'s scope set).
  const { column: actionsColumn, sheets: participantActionSheets } =
    useParticipantActionsColumn(eventId, { withNote: true });

  const categoryName = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories.data ?? []) map.set(c.id, c.name);
    return map;
  }, [categories.data]);

  const rows = useMemo(
    () => applyFilters(view.data?.participants ?? [], filters),
    [view.data, filters],
  );

  const columns: ColumnDef<OperationalParticipantDto>[] = [
    {
      header: "СТАТУС",
      accessorFn: (r) => r.logistics.status,
      size: 160,
      cell: ({ row }) => {
        const r = row.original;
        const registrationId = r.registration.id;
        return (
          <select
            className="w-full rounded-md border border-input bg-background px-2 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-60"
            value={r.logistics.status}
            disabled={!mayWrite || pendingRowIds.has(registrationId)}
            onChange={(e) => {
              const status = e.target.value as ArrivalStatus;
              setPendingRowIds((prev) => new Set(prev).add(registrationId));
              setStatus.mutate(
                { registrationId, status },
                {
                  onSettled: () =>
                    setPendingRowIds((prev) => {
                      const next = new Set(prev);
                      next.delete(registrationId);
                      return next;
                    }),
                },
              );
            }}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {ARRIVAL_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        );
      },
    },
    {
      header: "ID",
      accessorFn: (r) => r.registration.code,
      size: 80,
      cell: ({ row }) => row.original.registration.code,
    },
    {
      // See ParticipantsPage: explicit id so the card heading is not tied to
      // the header string.
      id: "name",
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
      header: "КЛАС",
      accessorFn: (r) => r.registration.grade,
      size: 64,
      cell: ({ row }) => row.original.registration.grade ?? "—",
    },
    {
      header: "ГРАД",
      accessorFn: (r) => r.school?.settlement ?? null,
      cell: ({ row }) => row.original.school?.settlement ?? "—",
    },
    {
      header: "ТЕЛЕФОН",
      accessorFn: (r) => r.participant?.phone ?? null,
      cell: ({ row }) => <PhoneCell phone={row.original.participant?.phone} />,
    },
    {
      header: "КАТЕГОРИЯ",
      accessorFn: (r) =>
        r.registration.categoryId
          ? categoryName.get(r.registration.categoryId) ?? "Неизв. категория"
          : null,
      cell: ({ row }) => {
        const { categoryId } = row.original.registration;
        if (!categoryId) return "—";
        const name = categoryName.get(categoryId);
        if (name) return name;
        // categoryId is set but absent from the map (stale/deleted category) —
        // render this distinctly from "genuinely unset" so an audit doesn't
        // read the two cases as the same thing.
        return (
          <span
            className="italic text-muted-foreground"
            title="Категорията не бе намерена (изтрита или невалидна)"
          >
            Неизв. категория
          </span>
        );
      },
    },
    {
      header: "ПРИДРУЖИТЕЛ",
      accessorFn: (r) => r.guardian?.name ?? null,
      cell: ({ row }) => {
        const { guardian } = row.original;
        return guardian ? (
          <div className="text-xs">
            <div>{guardian.name ?? "—"}</div>
            <PhoneCell phone={guardian.phone} fallback={null} />
          </div>
        ) : (
          "—"
        );
      },
    },
    {
      header: "АВТОБУС",
      accessorFn: (r) => r.bus?.name ?? null,
      cell: ({ row }) => row.original.bus?.name ?? "—",
    },
    {
      header: "ХОТЕЛ",
      accessorFn: (r) => r.hotel?.name ?? null,
      cell: ({ row }) => row.original.hotel?.name ?? "—",
    },
    actionsColumn,
  ];

  // Gate on categories too, not just the participants view: if the categories
  // query settles later, every КАТЕГОРИЯ cell would briefly show "—" and then
  // flip to a real name once it lands.
  if (view.isLoading || categories.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  const t = view.data?.totals;

  return (
    <div>
      <PageTitle>Регистратура</PageTitle>

      {t ? (
        <div className="mt-3">
          <KpiChips
            chips={[
              {
                // Deviates from the brief's literal formula (`total - arrived`,
                // copied from the spec): that count includes `not_coming`
                // rows, inflating the number staff use to judge remaining
                // work (39 of 547 "unregistered" in the live data will never
                // arrive). Subtracting `notComing` yields "still expected,
                // not yet arrived".
                //
                // Note this still isn't confirmed to match legacy's own
                // number: legacy showed 23 "нерегистрирани" alongside 481
                // "регистрирани" on a 616-row event, and 616 − 481 = 135 ≠ 23
                // — so the spec's literal formula doesn't reproduce legacy's
                // number either. Legacy's exact semantics are unconfirmed.
                count: t.total - t.arrived - t.notComing,
                label: "нерегистрирани",
              },
              {
                count: t.notComing,
                label: "няма да дойдат",
                tone: "bg-destructive/15 text-destructive",
              },
              { count: t.organisedTransport, label: "пътуват" },
              {
                count: t.arrived,
                label: "регистрирани",
                tone: "bg-success/15 text-success",
              },
            ]}
          />
        </div>
      ) : null}

      <FilterBar
        activeFilterCount={countActiveFilters(filters)}
        search={filters.search ?? ""}
        onSearchChange={(search) => setFilters((f) => ({ ...f, search }))}
        onClear={() => setFilters({})}
      >
        <select
          className="rounded-md border border-input bg-background px-2 py-2 text-sm"
          value={filters.hotel ?? ""}
          onChange={(e) =>
            setFilters((f) => ({ ...f, hotel: e.target.value || undefined }))
          }
        >
          <option value="">Всички хотели</option>
          {(hotels.data ?? []).map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
          <option value={NO_HOTEL}>Без настаняване</option>
        </select>

        <select
          className="rounded-md border border-input bg-background px-2 py-2 text-sm"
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
      </FilterBar>

      <OpsTable
        // Leading column here is СТАТУС — a dropdown, not a name. The card is
        // headed by the participant instead.
        primaryColumnId="name"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.registration.id}
        rowTint={(r) => ARRIVAL_ROW_TINT[r.logistics.status]}
      />
      {participantActionSheets}
    </div>
  );
}
