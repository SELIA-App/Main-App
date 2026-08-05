import { useMemo, useState } from "react";
import {
  useOperationalParticipants,
  useSetArrivalStatus,
  useEventHotels,
  useBuses,
} from "@/application/accommodation";
import { useCategories } from "@/application/events";
import { useMe } from "@/application/me";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type {
  ArrivalStatus,
  OperationalParticipantDto,
} from "@/core/entities/accommodation";
import { FilterBar } from "@/ui/components/accommodation/FilterBar";
import { KpiChips } from "@/ui/components/accommodation/KpiChips";
import { OpsTable, type OpsColumn } from "@/ui/components/accommodation/OpsTable";
import {
  ARRIVAL_ROW_TINT,
  ARRIVAL_STATUS_LABELS,
} from "@/ui/components/accommodation/labels";
import { canManageAccommodation } from "@/ui/components/accommodation/scopes";
import { applyFilters, NO_HOTEL, type OpsFilters } from "@/ui/lib/filtering";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";

const STATUSES: ArrivalStatus[] = [
  "not_boarded",
  "boarded",
  "arrived",
  "not_coming",
];

/** `Регистратура` — the arrivals desk. Scope: manage:arrivals. */
export function RegistryPage() {
  const { eventId } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const hotels = useEventHotels(eventId);
  const me = useMe();
  // GET /events/:eventId/buses requires `manage:accommodation` (admin only) —
  // an admissioner (manage:arrivals) would 403. Only fire the request, and
  // only render the coach filter, for a principal who actually holds that
  // scope; everyone else just doesn't get a coach filter rather than a
  // filter that silently 403s. Mirrors the enabled-gating useEventHotels
  // already does for the same reason.
  const canSeeBuses = canManageAccommodation(me.data);
  const buses = useBuses(canSeeBuses ? eventId : "");
  const categories = useCategories(eventId);
  const setStatus = useSetArrivalStatus(eventId);
  const [filters, setFilters] = useState<OpsFilters>({});

  const categoryName = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories.data ?? []) map.set(c.id, c.name);
    return map;
  }, [categories.data]);

  const rows = useMemo(
    () => applyFilters(view.data?.participants ?? [], filters),
    [view.data, filters],
  );

  const columns: OpsColumn<OperationalParticipantDto>[] = [
    {
      header: "СТАТУС",
      className: "w-40",
      cell: (r) => (
        <select
          className="w-full rounded-md border border-input bg-background px-2 py-1 text-sm"
          value={r.logistics.status}
          disabled={setStatus.isPending}
          onChange={(e) =>
            setStatus.mutate({
              registrationId: r.registration.id,
              status: e.target.value as ArrivalStatus,
            })
          }
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {ARRIVAL_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      ),
    },
    { header: "ID", className: "w-20", cell: (r) => r.registration.code },
    { header: "ИМЕНА", cell: (r) => r.participant?.name ?? "—" },
    { header: "УЧИЛИЩЕ", cell: (r) => r.school?.name ?? "—" },
    { header: "КЛАС", className: "w-16", cell: (r) => r.registration.grade ?? "—" },
    { header: "ГРАД", cell: (r) => r.school?.settlement ?? "—" },
    {
      header: "ТЕЛЕФОН",
      cell: (r) =>
        r.participant?.phone ? (
          <a className="text-primary hover:underline" href={`tel:${r.participant.phone}`}>
            {r.participant.phone}
          </a>
        ) : (
          "—"
        ),
    },
    {
      header: "КАТЕГОРИЯ",
      cell: (r) =>
        r.registration.categoryId
          ? categoryName.get(r.registration.categoryId) ?? "—"
          : "—",
    },
    {
      header: "ПРИДРУЖИТЕЛ",
      cell: (r) =>
        r.guardian ? (
          <div className="text-xs">
            <div>{r.guardian.name ?? "—"}</div>
            {r.guardian.phone ? (
              <a className="text-primary hover:underline" href={`tel:${r.guardian.phone}`}>
                {r.guardian.phone}
              </a>
            ) : null}
          </div>
        ) : (
          "—"
        ),
    },
    { header: "АВТОБУС", cell: (r) => r.bus?.name ?? "—" },
    { header: "ХОТЕЛ", cell: (r) => r.hotel?.name ?? "—" },
  ];

  if (view.isLoading) return <Skeleton className="h-96 w-full" />;

  const t = view.data?.totals;

  return (
    <div>
      <PageTitle>Регистратура</PageTitle>

      {t ? (
        <div className="mt-3">
          <KpiChips
            chips={[
              { count: t.total - t.arrived, label: "нерегистрирани" },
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

        {canSeeBuses ? (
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
        ) : null}
      </FilterBar>

      <OpsTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.registration.id}
        rowTint={(r) => ARRIVAL_ROW_TINT[r.logistics.status]}
      />
    </div>
  );
}
