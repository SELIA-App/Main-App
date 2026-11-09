import { useEffect, useMemo, useState } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { UserPlus } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  useEventHotels,
  useOperationalParticipants,
  useSetAttendanceIntent,
} from "@/application/accommodation";
import { useMe } from "@/application/me";
import { useCategories } from "@/application/events";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type {
  OperationalParticipantDto,
  PaymentField,
} from "@/core/entities/accommodation";
import { CategoryWithExtras } from "@/ui/components/accommodation/CategoryWithExtras";
import { CallStatusToggle } from "@/ui/components/accommodation/CallStatusToggle";
import { FilterBar } from "@/ui/components/accommodation/FilterBar";
import { KpiChips } from "@/ui/components/accommodation/KpiChips";
import { OpsTable } from "@/ui/components/accommodation/OpsTable";
import { AccommodationTypeSelect } from "@/ui/components/accommodation/AccommodationTypeSelect";
import { PaymentSelect } from "@/ui/components/accommodation/PaymentSelect";
import { TransportTypeSelect } from "@/ui/components/accommodation/TransportTypeSelect";
import { PhoneCell } from "@/ui/components/accommodation/PhoneCell";
import {
  ACCOMMODATION_KIND_LABELS,
  ARRIVAL_STATUS_LABELS,
  AWAITING_PLACEMENT_LABEL,
  PAYMENT_STATUS_LABELS,
  genderLabel,
  isAwaitingPlacement,
  paymentStatusesFor,
  roleLabel,
} from "@/ui/components/accommodation/labels";
import {
  canAddParticipant,
  canEditRegistrations,
  canWriteAttendanceIntent,
  canWriteCallStatus,
  canWritePayment,
} from "@/ui/components/accommodation/scopes";
import { useParticipantActionsColumn } from "@/ui/components/accommodation/useParticipantActionsColumn";
import {
  AWAITING_PLACEMENT,
  OWN_ACCOMMODATION,
  applyFilters,
  countActiveFilters,
  type OpsFilters,
} from "@/ui/lib/filtering";
import { Button } from "@/ui/components/ui/button";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";

/** `Участници` — the hotel desk's master table. Scope: accommodation:rooms. */
export function ParticipantsPage() {
  const { eventId, eventSlug } = useOperationalEvent();
  const search = useSearch({ strict: false }) as { hotel?: string };
  const view = useOperationalParticipants(eventId);
  const hotels = useEventHotels(eventId);
  const me = useMe();
  const categories = useCategories(eventId);
  const categoryName = useMemo(
    () => new Map((categories.data ?? []).map((c) => [c.id, c.name])),
    [categories.data],
  );
  const setIntent = useSetAttendanceIntent(eventId);
  const [filters, setFilters] = useState<OpsFilters>({});
  // Endpoint scope gates (Task 11 finding #2): the nav only gets this page in
  // front of `accommodation:admin` / `accommodation:rooms` principals,
  // but a bookmarked URL bypasses the nav. Gate each write control on the
  // scope ITS endpoint actually requires (accommodation-ops-routes.ts), not on
  // whatever got the operator onto this page, and render disabled rather than
  // remove the column so the table still matches legacy's layout.
  const mayWritePayment = canWritePayment(me.data, "accommodationStatus");
  const mayWriteAttendance = canWriteAttendanceIntent(me.data);
  const mayWriteCallStatus = canWriteCallStatus(me.data);
  // Transport and accommodation type are `PATCH /registrations/:id`:
  // events:admin or a desk.
  const mayEditRegistration = canEditRegistrations(me.data);
  // `withNote`: legacy's Коментар button (staff-only rooming notes) lives on
  // this screen's ДЕЙСТВИЯ column. This participant list is the one desk screen
  // whose card and edit sheet show „Допълнителни категории“ (Registry, rooms,
  // hotels and the coach screens do not).
  const { column: actionsColumn, sheets: participantActionSheets } =
    useParticipantActionsColumn(eventId, {
      withNote: true,
      additionalCategories: true,
    });

  // The nav's per-hotel entries arrive as ?hotel=; mirror them into the filter
  // on every change (not just mount), so navigating Beta -> Alpha ->
  // Очаква разпределение actually re-filters each time instead of sticking to the
  // first value.
  useEffect(() => {
    setFilters((f) => ({ ...f, hotel: search.hotel }));
  }, [search.hotel]);

  // `setIntent` is ONE `useMutation()` instance shared by every row's ЩЕ
  // ДОЙДЕ? button — `.isPending` alone would disable all ~600 rows' buttons
  // while any single write is in flight. The payment columns no longer need
  // an equivalent Set: `PaymentSelect` (below) owns its own `useSetPayment`
  // instance per rendered cell, so its own `.isPending` is already per-row.
  const [pendingAttendance, setPendingAttendance] = useState<
    ReadonlySet<string>
  >(() => new Set());

  // Memoized (not a plain `?? []`) so it's a stable reference across renders —
  // otherwise every `useMemo` below that depends on it would recompute on
  // every render regardless of whether the underlying data actually changed.
  const all = useMemo(() => view.data?.participants ?? [], [view.data]);
  const rows = useMemo(() => applyFilters(all, filters), [all, filters]);

  // One chip per payment status that applies to each service, derived from
  // the labels so a new status can't silently drop out of the counts.
  const paymentChips = useMemo(() => {
    const chipsFor = (field: PaymentField) =>
      paymentStatusesFor(field).map((status) => ({
        count: all.filter((r) => r.payment[field] === status).length,
        label: PAYMENT_STATUS_LABELS[status],
      }));
    return {
      accommodation: chipsFor("accommodationStatus"),
      transport: chipsFor("transportAdvanceStatus"),
    };
  }, [all]);

  // Participants with no transport type picked yet fall in neither chip.
  const transportCounts = useMemo(
    () => ({
      personal: all.filter((r) => r.registration.transportationType === "personal")
        .length,
      organized: all.filter(
        (r) =>
          r.registration.transportationType !== null &&
          r.registration.transportationType !== "personal",
      ).length,
    }),
    [all],
  );

  const awaitingPlacement = useMemo(
    () =>
      all.filter((r) => isAwaitingPlacement(r.registration.accommodationType, r.hotel))
        .length,
    [all],
  );

  const schools = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of all) if (r.school) map.set(r.school.id, r.school.name);
    return [...map].sort((a, b) => a[1].localeCompare(b[1], "bg"));
  }, [all]);

  const cities = useMemo(
    () =>
      [...new Set(all.map((r) => r.school?.settlement).filter(Boolean))].sort(
        (a, b) => String(a).localeCompare(String(b), "bg"),
      ) as string[],
    [all],
  );

  const roles = useMemo(
    () => [...new Set(all.map((r) => r.registration.participationRole))],
    [all],
  );

  const columns: ColumnDef<OperationalParticipantDto>[] = [
    {
      header: "КЛАС",
      accessorFn: (r) => r.registration.grade,
      size: 112,
      cell: ({ row }) => {
        const r = row.original;
        return (
          <div className="text-xs">
            <div>{r.registration.grade ?? "—"}</div>
            <div className="text-muted-foreground">
              {roleLabel(r.registration.participationRole)}
            </div>
          </div>
        );
      },
    },
    {
      // Explicit `id` so `primaryColumnId` below does not depend on the
      // Bulgarian header string, which TanStack would otherwise derive the id
      // from — renaming the header would silently move the card heading.
      id: "name",
      header: "ИМЕ",
      accessorFn: (r) => r.participant?.name ?? null,
      cell: ({ row }) => (
        <span className="font-semibold text-primary">
          {row.original.participant?.name ?? "—"}
        </span>
      ),
    },
    {
      header: "ПОЛ",
      accessorFn: (r) => r.participant?.gender ?? null,
      size: 64,
      cell: ({ row }) => genderLabel(row.original.participant?.gender ?? null),
    },
    {
      header: "УЧИЛИЩЕ - ГРАД",
      accessorFn: (r) =>
        r.school ? `${r.school.name} - ${r.school.settlement}` : null,
      cell: ({ row }) => {
        const { school } = row.original;
        return school ? `${school.name} - ${school.settlement}` : "—";
      },
    },
    {
      header: "КАТЕГОРИЯ",
      accessorFn: (r) =>
        r.registration.categoryId
          ? (categoryName.get(r.registration.categoryId) ?? null)
          : null,
      cell: ({ row }) => {
        const { registration } = row.original;
        const name = registration.categoryId
          ? (categoryName.get(registration.categoryId) ?? null)
          : null;
        return (
          <CategoryWithExtras
            main={name ?? "—"}
            mainName={name}
            additional={registration.additionalCategories}
          />
        );
      },
    },
    {
      header: "ТЕЛЕФОН",
      accessorFn: (r) => r.participant?.phone ?? null,
      cell: ({ row }) => <PhoneCell phone={row.original.participant?.phone} />,
    },
    {
      header: "СТАЯ",
      accessorFn: (r) => r.room?.label ?? null,
      size: 96,
      cell: ({ row }) => row.original.room?.label ?? "—",
    },
    {
      header: "НАСТАНЯВАНЕ",
      accessorFn: (r) => r.registration.accommodationType,
      size: 168,
      cell: ({ row }) => (
        <AccommodationTypeSelect
          eventId={eventId}
          registrationId={row.original.registration.id}
          value={row.original.registration.accommodationType}
          hotel={row.original.hotel}
          scopeDisabled={!mayEditRegistration}
        />
      ),
    },
    {
      header: "ПЛАЩАНЕ - НАСТАНЯВАНЕ",
      accessorFn: (r) => r.payment.accommodationStatus,
      size: 176,
      cell: ({ row }) => (
        <PaymentSelect
          eventId={eventId}
          registrationId={row.original.registration.id}
          field="accommodationStatus"
          value={row.original.payment.accommodationStatus}
          scopeDisabled={!mayWritePayment}
        />
      ),
    },
    {
      header: "ТРАНСПОРТ",
      accessorFn: (r) => r.registration.transportationType,
      size: 168,
      cell: ({ row }) => (
        <TransportTypeSelect
          eventId={eventId}
          registrationId={row.original.registration.id}
          value={row.original.registration.transportationType}
          scopeDisabled={!mayEditRegistration}
        />
      ),
    },
    {
      header: "ПЛАЩАНЕ - ТРАНСПОРТ",
      accessorFn: (r) => r.payment.transportAdvanceStatus,
      size: 176,
      cell: ({ row }) => (
        <PaymentSelect
          eventId={eventId}
          registrationId={row.original.registration.id}
          field="transportAdvanceStatus"
          value={row.original.payment.transportAdvanceStatus}
          scopeDisabled={!mayWritePayment}
        />
      ),
    },
    {
      // Read-only arrival status as text (the projection's derived status).
      header: "СТАТУС",
      accessorFn: (r) => r.logistics.status,
      size: 128,
      cell: ({ row }) => ARRIVAL_STATUS_LABELS[row.original.logistics.status],
    },
    {
      // Legacy's round red/yellow/green toggle on this screen: the call
      // status ("СТАТУС НА ОБАЖДАНЕ"). The toggle computes the next state and
      // sends it explicitly — see `CallStatusToggle`.
      header: "ОБАЖДАНЕ",
      accessorFn: (r) => r.logistics.callStatus,
      size: 104,
      cell: ({ row }) => (
        <CallStatusToggle
          eventId={eventId}
          registrationId={row.original.registration.id}
          value={row.original.logistics.callStatus}
          scopeDisabled={!mayWriteCallStatus}
        />
      ),
    },
    {
      header: "ЩЕ ДОЙДЕ?",
      accessorFn: (r) => r.logistics.willAttend,
      size: 112,
      cell: ({ row }) => {
        const r = row.original;
        const registrationId = r.registration.id;
        return (
          <button
            type="button"
            disabled={!mayWriteAttendance || pendingAttendance.has(registrationId)}
            title={r.logistics.willAttend ? "Ще дойде" : "Няма да дойде"}
            onClick={() => {
              setPendingAttendance((prev) => new Set(prev).add(registrationId));
              setIntent.mutate(
                { registrationId, willAttend: !r.logistics.willAttend },
                {
                  onSettled: () =>
                    setPendingAttendance((prev) => {
                      const next = new Set(prev);
                      next.delete(registrationId);
                      return next;
                    }),
                },
              );
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
              r.logistics.willAttend
                ? "bg-success text-success-foreground hover:opacity-90"
                : "bg-destructive text-destructive-foreground hover:opacity-90"
            }`}
          >
            {r.logistics.willAttend ? "✓" : "✕"}
          </button>
        );
      },
    },
    actionsColumn,
  ];

  if (view.isLoading) return <Skeleton className="h-96 w-full" />;

  const t = view.data?.totals;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>Участници</PageTitle>
        {canAddParticipant(me.data) ? (
          <Button size="sm" asChild>
            <Link
              to="/accommodation/$eventSlug/add-participant"
              params={{ eventSlug }}
            >
              <UserPlus className="mr-1.5 size-4" />
              Добави участник
            </Link>
          </Button>
        ) : null}
      </div>

      {t ? (
        <div className="mt-3">
          <KpiChips
            className="mb-2"
            chips={[
              { count: t.willAttend, label: "ще дойдат", tone: "bg-success/15 text-success" },
              {
                count: t.notComing,
                label: "няма да дойдат",
                tone: "bg-destructive/15 text-destructive",
              },
              {
                count: transportCounts.personal,
                label: "със собствен транспорт",
                tone: "bg-brand-blue/15 text-brand-blue",
              },
              {
                count: transportCounts.organized,
                label: "с организиран транспорт",
                tone: "bg-brand-purple/15 text-brand-purple",
              },
            ]}
          />
          <KpiChips
            className="mb-1"
            label="Настаняване"
            chips={[
              {
                count: awaitingPlacement,
                label: AWAITING_PLACEMENT_LABEL.toLowerCase(),
                tone: "bg-warning/15 text-warning",
              },
              ...paymentChips.accommodation,
            ]}
          />
          <KpiChips label="Транспорт" chips={paymentChips.transport} />
        </div>
      ) : null}

      <FilterBar
        activeFilterCount={countActiveFilters(filters)}
        search={filters.search ?? ""}
        searchPlaceholder="Търси..."
        onSearchChange={(s) => setFilters((f) => ({ ...f, search: s }))}
        onClear={() => setFilters({})}
      >
        <select
          className="rounded-md border border-input bg-background px-2 py-2 text-sm"
          value={filters.schoolId ?? ""}
          onChange={(e) =>
            setFilters((f) => ({ ...f, schoolId: e.target.value || undefined }))
          }
        >
          <option value="">Всички училища</option>
          {schools.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>

        <select
          className="rounded-md border border-input bg-background px-2 py-2 text-sm"
          value={filters.city ?? ""}
          onChange={(e) =>
            setFilters((f) => ({ ...f, city: e.target.value || undefined }))
          }
        >
          <option value="">Всички градове</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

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
          <option value={AWAITING_PLACEMENT}>{AWAITING_PLACEMENT_LABEL}</option>
          <option value={OWN_ACCOMMODATION}>{ACCOMMODATION_KIND_LABELS.personal}</option>
        </select>

        <select
          className="rounded-md border border-input bg-background px-2 py-2 text-sm"
          value={filters.participationRole ?? ""}
          onChange={(e) =>
            setFilters((f) => ({
              ...f,
              participationRole: e.target.value || undefined,
            }))
          }
        >
          <option value="">Всички типове</option>
          {roles.map((r) => (
            <option key={r} value={r}>
              {roleLabel(r)}
            </option>
          ))}
        </select>
      </FilterBar>

      <OpsTable
        // The phone card is headed by the participant's name, not by КЛАС —
        // this screen's leading column is a fact about the row, not its
        // identity, and a card titled "11 · Ученик" names nobody. Desktop
        // column order is unchanged.
        primaryColumnId="name"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.registration.id}
      />
      {participantActionSheets}
    </div>
  );
}
