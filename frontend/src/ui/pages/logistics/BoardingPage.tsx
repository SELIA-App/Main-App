import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  useOperationalParticipants,
  useSetBoarding,
} from "@/application/accommodation";
import { useMe } from "@/application/me";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import { NOT_ASSIGNED_MESSAGE, useCoachScope } from "./useCoachScope";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { FilterBar } from "@/ui/components/accommodation/FilterBar";
import { KpiChips } from "@/ui/components/accommodation/KpiChips";
import { OpsTable } from "@/ui/components/accommodation/OpsTable";
import { PhoneCell } from "@/ui/components/accommodation/PhoneCell";
import { canManageBoarding } from "@/ui/components/accommodation/scopes";
import { applyFilters, countActiveFilters, type OpsFilters } from "@/ui/lib/filtering";
import { Button } from "@/ui/components/ui/button";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { toCsv, downloadCsv } from "@/ui/lib/csv";

/**
 * `Качване в автобус` — marking who boarded (`logistics:boarding` for their
 * coach, `logistics:admin` for every coach).
 *
 * Resolution of spec Q14: this screen and `В автобуса` (InBusPage.tsx) run on
 * the same coach-assigned population but exist for different jobs — this one
 * is the boarding stamp, the other settles transport payment. Kept genuinely
 * distinct rather than collapsed into one screen.
 */
export function BoardingPage() {
  const { eventId } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const { buses, isEscort, notAssigned } = useCoachScope(eventId);
  const setBoarding = useSetBoarding(eventId);
  const me = useMe();
  // `POST …/boarding` requires `logistics:boarding` exactly
  // (accommodation-ops-routes.ts) — gate the toggle on it directly (Task 11
  // finding #2) rather than on however the operator reached this page, so a
  // bookmarked URL renders it disabled instead of live-and-403ing.
  const mayWrite = canManageBoarding(me.data);
  const [filters, setFilters] = useState<OpsFilters>({});
  // Per-row in-flight tracking, same reasoning as RegistryPage's СТАТУС
  // dropdown: `setBoarding` is one `useMutation()` shared by every row's
  // toggle button, so `setBoarding.isPending` alone would disable every row
  // while any single write is in flight. Only the row actually being written
  // should disable.
  const [pendingRowIds, setPendingRowIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  // Only participants actually on a coach appear on this screen.
  const onCoach = useMemo(
    () => (view.data?.participants ?? []).filter((p) => p.bus !== null),
    [view.data],
  );
  const rows = useMemo(() => applyFilters(onCoach, filters), [onCoach, filters]);

  const boardedCount = onCoach.filter((p) => p.logistics.boardedAt !== null).length;

  const columns: ColumnDef<OperationalParticipantDto>[] = [
    {
      header: "СТАТУС",
      accessorFn: (r) => r.logistics.boardedAt !== null,
      size: 144,
      cell: ({ row }) => {
        const r = row.original;
        const registrationId = r.registration.id;
        const boarded = r.logistics.boardedAt !== null;
        return (
          <button
            type="button"
            disabled={!mayWrite || pendingRowIds.has(registrationId)}
            onClick={() => {
              setPendingRowIds((prev) => new Set(prev).add(registrationId));
              setBoarding.mutate(
                { registrationId, boarded: !boarded },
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
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-60 ${
              boarded
                ? "bg-success/15 text-success"
                : "bg-destructive/15 text-destructive"
            }`}
          >
            {boarded ? "Качил се" : "Не се е качил"}
          </button>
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
      header: "ТЕЛЕФОН",
      accessorFn: (r) => r.participant?.phone ?? null,
      cell: ({ row }) => <PhoneCell phone={row.original.participant?.phone} />,
    },
    {
      header: "ПРИДРУЖИТЕЛ",
      accessorFn: (r) => r.guardian?.name ?? null,
      cell: ({ row }) => row.original.guardian?.name ?? "—",
    },
  ];

  if (view.isLoading || buses.isLoading) return <Skeleton className="h-96 w-full" />;
  if (notAssigned) {
    return (
      <div>
        <PageTitle>Качване в автобус</PageTitle>
        <p className="mt-4 text-muted-foreground">{NOT_ASSIGNED_MESSAGE}</p>
      </div>
    );
  }

  return (
    <div>
      {/* `flex-wrap`: below ~340px the title and the export button no
          longer fit on one line, and without wrapping the row pushed the
          whole page into horizontal scroll — the table has its own
          scroller and must be the only thing that scrolls sideways. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>Качване в автобус</PageTitle>
        <Button
          type="button"
          variant="secondary"
          onClick={() =>
            downloadCsv(
              "transport.csv",
              toCsv(
                ["ID", "ИМЕНА", "УЧИЛИЩЕ", "ГРАД", "ТЕЛЕФОН", "АВТОБУС", "КАЧИЛ СЕ"],
                rows.map((r) => [
                  r.registration.code,
                  r.participant?.name ?? "",
                  r.school?.name ?? "",
                  r.school?.settlement ?? "",
                  r.participant?.phone ?? "",
                  r.bus?.name ?? "",
                  r.logistics.boardedAt !== null ? "Да" : "Не",
                ]),
              ),
            )
          }
        >
          Експорт на транспорт
        </Button>
      </div>

      <div className="mt-3">
        <KpiChips
          chips={[
            { count: boardedCount, label: "качили се", tone: "bg-success/15 text-success" },
            {
              count: onCoach.length - boardedCount,
              label: "не са се качили",
              tone: "bg-destructive/15 text-destructive",
            },
          ]}
        />
      </div>

      <FilterBar
        activeFilterCount={countActiveFilters(filters)}
        search={filters.search ?? ""}
        searchPlaceholder="Търси..."
        onSearchChange={(search) => setFilters((f) => ({ ...f, search }))}
        onClear={() => setFilters({})}
      >
        {isEscort ? null : (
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
        )}

        <select
          className="rounded-md border border-input bg-background px-2 py-2 text-sm"
          value={filters.boarding ?? ""}
          onChange={(e) =>
            setFilters((f) => ({ ...f, boarding: e.target.value || undefined }))
          }
        >
          <option value="">Всички</option>
          <option value="boarded">Качили се</option>
          <option value="not_boarded">Не са се качили</option>
        </select>
      </FilterBar>

      <OpsTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.registration.id}
        rowTint={(r) =>
          r.logistics.boardedAt !== null ? "bg-success/10" : "bg-destructive/10"
        }
      />
    </div>
  );
}
