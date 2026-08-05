import { useMemo, useState } from "react";
import {
  useBuses,
  useOperationalParticipants,
  useSetPayment,
} from "@/application/accommodation";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type {
  OperationalParticipantDto,
  PaymentStatus,
} from "@/core/entities/accommodation";
import { FilterBar } from "@/ui/components/accommodation/FilterBar";
import { KpiChips } from "@/ui/components/accommodation/KpiChips";
import { OpsTable, type OpsColumn } from "@/ui/components/accommodation/OpsTable";
import {
  PAYMENT_STATUS_LABELS,
  PAYMENT_UNSET_LABEL,
} from "@/ui/components/accommodation/labels";
import { applyFilters, type OpsFilters } from "@/ui/lib/filtering";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";

const PAYMENTS = Object.keys(PAYMENT_STATUS_LABELS) as PaymentStatus[];

/**
 * `В автобуса` — the conductor's payment desk. Scope: manage:boarding.
 *
 * This is what distinguishes it from `Качване в автобуса` (BusBoardingPage.tsx,
 * spec Q14): same coach-assigned rows, but the job here is settling transport
 * payment, not marking boarding.
 */
export function InBusPage() {
  const { eventId } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const buses = useBuses(eventId);
  const setPayment = useSetPayment(eventId);
  const [filters, setFilters] = useState<OpsFilters>({});
  // Per-row in-flight tracking, same reasoning as RegistryPage/BusBoardingPage:
  // `setPayment` is one `useMutation()` shared by every row's dropdown, so
  // `setPayment.isPending` alone would disable every row while any single
  // write is in flight.
  const [pendingRowIds, setPendingRowIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const onCoach = useMemo(
    () => (view.data?.participants ?? []).filter((p) => p.bus !== null),
    [view.data],
  );
  const rows = useMemo(() => applyFilters(onCoach, filters), [onCoach, filters]);
  const boardedCount = onCoach.filter((p) => p.logistics.boardedAt !== null).length;

  const columns: OpsColumn<OperationalParticipantDto>[] = [
    {
      header: "СТАТУС НА ПЛАЩАНЕ",
      className: "w-52",
      cell: (r) => {
        const registrationId = r.registration.id;
        return (
          <select
            className="w-full rounded-md border border-input bg-background px-2 py-1 text-sm"
            value={r.payment.transportStatus ?? ""}
            disabled={pendingRowIds.has(registrationId)}
            onChange={(e) => {
              setPendingRowIds((prev) => new Set(prev).add(registrationId));
              // Send ONLY transportStatus — omitting accommodationStatus
              // leaves the hotel desk's value untouched server-side. Sending
              // the empty option sends `transportStatus: null`, clearing it.
              setPayment.mutate(
                {
                  registrationId,
                  transportStatus: (e.target.value || null) as PaymentStatus | null,
                },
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
            <option value="">{PAYMENT_UNSET_LABEL}</option>
            {PAYMENTS.map((p) => (
              <option key={p} value={p}>
                {PAYMENT_STATUS_LABELS[p]}
              </option>
            ))}
          </select>
        );
      },
    },
    { header: "ID", className: "w-20", cell: (r) => r.registration.code },
    { header: "ИМЕНА", cell: (r) => r.participant?.name ?? "—" },
    { header: "УЧИЛИЩЕ", cell: (r) => r.school?.name ?? "—" },
    { header: "ГРАД", cell: (r) => r.school?.settlement ?? "—" },
    { header: "КЛАС", className: "w-16", cell: (r) => r.registration.grade ?? "—" },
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
    { header: "ПРИДРУЖИТЕЛ", cell: (r) => r.guardian?.name ?? "—" },
    { header: "ХОТЕЛ", cell: (r) => r.hotel?.name ?? "—" },
  ];

  if (view.isLoading) return <Skeleton className="h-96 w-full" />;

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
        search={filters.search ?? ""}
        searchPlaceholder="Търси..."
        onSearchChange={(search) => setFilters((f) => ({ ...f, search }))}
        onClear={() => setFilters({})}
      >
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
