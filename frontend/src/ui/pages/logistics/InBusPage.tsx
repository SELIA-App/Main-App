import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { useOperationalParticipants } from "@/application/accommodation";
import { useMe } from "@/application/me";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import { NOT_ASSIGNED_MESSAGE, useCoachScope } from "./useCoachScope";
import type {
  OperationalParticipantDto,
  PaymentStatus,
} from "@/core/entities/accommodation";
import { FilterBar } from "@/ui/components/accommodation/FilterBar";
import { KpiChips } from "@/ui/components/accommodation/KpiChips";
import { OpsTable } from "@/ui/components/accommodation/OpsTable";
import { PaymentSelect } from "@/ui/components/accommodation/PaymentSelect";
import { PhoneCell } from "@/ui/components/accommodation/PhoneCell";
import { PAYMENT_STATUS_LABELS } from "@/ui/components/accommodation/labels";
import { canWritePayment } from "@/ui/components/accommodation/scopes";
import { applyFilters, countActiveFilters, type OpsFilters } from "@/ui/lib/filtering";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";

const PAYMENTS = Object.keys(PAYMENT_STATUS_LABELS) as PaymentStatus[];

/**
 * `В автобуса` — the escort records transport paid on the bus
 * (`logistics:boarding` for their coach, `logistics:admin` for every coach).
 *
 * This is what distinguishes it from `Качване в автобус` (BoardingPage.tsx,
 * spec Q14): same coach-assigned rows, but the job here is settling transport
 * payment, not marking boarding.
 */
export function InBusPage() {
  const { eventId } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const { buses, isEscort, notAssigned } = useCoachScope(eventId);
  const me = useMe();
  // `PATCH …/payment` accepts any accommodation:* or logistics:* permission
  // (accommodation-ops-routes.ts) — gate on the endpoint's
  // scope, not on whatever nav item got the operator here (Task 11 finding
  // #2), so a bookmarked URL renders the control disabled instead of live.
  const mayWritePayment = canWritePayment(me.data, "transportOnBusStatus");
  const [filters, setFilters] = useState<OpsFilters>({});

  const onCoach = useMemo(
    () => (view.data?.participants ?? []).filter((p) => p.bus !== null),
    [view.data],
  );
  const rows = useMemo(() => applyFilters(onCoach, filters), [onCoach, filters]);
  const boardedCount = onCoach.filter((p) => p.logistics.boardedAt !== null).length;

  const columns: ColumnDef<OperationalParticipantDto>[] = [
    {
      header: "СТАТУС НА ПЛАЩАНЕ",
      accessorFn: (r) => r.payment.transportOnBusStatus,
      size: 208,
      cell: ({ row }) => (
        <PaymentSelect
          eventId={eventId}
          registrationId={row.original.registration.id}
          field="transportOnBusStatus"
          value={row.original.payment.transportOnBusStatus}
          scopeDisabled={!mayWritePayment}
        />
      ),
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
      header: "КЛАС",
      accessorFn: (r) => r.registration.grade,
      size: 64,
      cell: ({ row }) => row.original.registration.grade ?? "—",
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
    {
      header: "ХОТЕЛ",
      accessorFn: (r) => r.hotel?.name ?? null,
      cell: ({ row }) => row.original.hotel?.name ?? "—",
    },
  ];

  if (view.isLoading || buses.isLoading) return <Skeleton className="h-96 w-full" />;
  if (notAssigned) {
    return (
      <div>
        <PageTitle>В автобуса</PageTitle>
        <p className="mt-4 text-muted-foreground">{NOT_ASSIGNED_MESSAGE}</p>
      </div>
    );
  }

  return (
    <div>
      <PageTitle>В автобуса</PageTitle>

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
          value={filters.transportPayment ?? ""}
          onChange={(e) =>
            setFilters((f) => ({
              ...f,
              transportPayment: e.target.value || undefined,
            }))
          }
        >
          <option value="">Всички</option>
          {PAYMENTS.map((p) => (
            <option key={p} value={p}>
              {PAYMENT_STATUS_LABELS[p]}
            </option>
          ))}
        </select>
      </FilterBar>

      <OpsTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.registration.id}
        rowTint={(r) => (r.logistics.boardedAt !== null ? "bg-success/10" : "")}
      />
    </div>
  );
}
