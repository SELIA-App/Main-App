import { useMemo, useState } from "react";
import { useBuses, useOperationalParticipants } from "@/application/accommodation";
import { useMe } from "@/application/me";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type {
  OperationalParticipantDto,
  PaymentStatus,
} from "@/core/entities/accommodation";
import { FilterBar } from "@/ui/components/accommodation/FilterBar";
import { KpiChips } from "@/ui/components/accommodation/KpiChips";
import { OpsTable, type OpsColumn } from "@/ui/components/accommodation/OpsTable";
import { PaymentSelect } from "@/ui/components/accommodation/PaymentSelect";
import { PhoneCell } from "@/ui/components/accommodation/PhoneCell";
import { PAYMENT_STATUS_LABELS } from "@/ui/components/accommodation/labels";
import { canWritePayment } from "@/ui/components/accommodation/scopes";
import { useParticipantActionsColumn } from "@/ui/components/accommodation/useParticipantActionsColumn";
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
  const me = useMe();
  // `PATCH …/payment` accepts manage:accommodation | manage:accommodation:rooms
  // | manage:boarding (accommodation-ops-routes.ts) — gate on the endpoint's
  // scope, not on whatever nav item got the operator here (Task 11 finding
  // #2), so a bookmarked URL renders the control disabled instead of live.
  const mayWritePayment = canWritePayment(me.data);
  const [filters, setFilters] = useState<OpsFilters>({});
  const { column: actionsColumn, sheets: participantActionSheets } =
    useParticipantActionsColumn(eventId);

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
      cell: (r) => (
        <PaymentSelect
          eventId={eventId}
          registrationId={r.registration.id}
          field="transportStatus"
          value={r.payment.transportStatus}
          scopeDisabled={!mayWritePayment}
        />
      ),
    },
    { header: "ID", className: "w-20", cell: (r) => r.registration.code },
    { header: "ИМЕНА", cell: (r) => r.participant?.name ?? "—" },
    { header: "УЧИЛИЩЕ", cell: (r) => r.school?.name ?? "—" },
    { header: "ГРАД", cell: (r) => r.school?.settlement ?? "—" },
    { header: "КЛАС", className: "w-16", cell: (r) => r.registration.grade ?? "—" },
    {
      header: "ТЕЛЕФОН",
      cell: (r) => <PhoneCell phone={r.participant?.phone} />,
    },
    { header: "ПРИДРУЖИТЕЛ", cell: (r) => r.guardian?.name ?? "—" },
    { header: "ХОТЕЛ", cell: (r) => r.hotel?.name ?? "—" },
    actionsColumn,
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
      {participantActionSheets}
    </div>
  );
}
