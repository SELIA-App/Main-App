import { useEffect, useMemo, useState } from "react";
import { useSearch } from "@tanstack/react-router";
import {
  useEventHotels,
  useOperationalParticipants,
  useSetAttendanceIntent,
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
  ARRIVAL_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_UNSET_LABEL,
  TRANSPORT_LABELS,
  roleLabel,
} from "@/ui/components/accommodation/labels";
import { applyFilters, NO_HOTEL, type OpsFilters } from "@/ui/lib/filtering";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";

const PAYMENTS = Object.keys(PAYMENT_STATUS_LABELS) as PaymentStatus[];

/** `Участници` — the hotel desk's master table. Scope: manage:accommodation:rooms. */
export function ParticipantsPage() {
  const { eventId } = useOperationalEvent();
  const search = useSearch({ strict: false }) as { hotel?: string };
  const view = useOperationalParticipants(eventId);
  const hotels = useEventHotels(eventId);
  const setPayment = useSetPayment(eventId);
  const setIntent = useSetAttendanceIntent(eventId);
  const [filters, setFilters] = useState<OpsFilters>({});

  // The nav's per-hotel entries arrive as ?hotel=; mirror them into the filter
  // on every change (not just mount), so navigating Beta -> Alpha -> Без
  // настаняване actually re-filters each time instead of sticking to the
  // first value.
  useEffect(() => {
    setFilters((f) => ({ ...f, hotel: search.hotel }));
  }, [search.hotel]);

  // `setPayment` and `setIntent` are each ONE `useMutation()` instance shared
  // by every row's controls — `.isPending` alone would disable all ~600 rows'
  // controls while any single write is in flight. This screen additionally has
  // TWO independently mutable payment columns per row, so a single per-row
  // Set is not enough either: writing ПЛАЩАНЕ must not disable ПЛАЩАНЕ -
  // ТРАНСПОРТ on the same row, and vice versa. Track each control's in-flight
  // rows separately.
  const [pendingAccommodation, setPendingAccommodation] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [pendingTransport, setPendingTransport] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [pendingAttendance, setPendingAttendance] = useState<
    ReadonlySet<string>
  >(() => new Set());

  // Memoized (not a plain `?? []`) so it's a stable reference across renders —
  // otherwise every `useMemo` below that depends on it would recompute on
  // every render regardless of whether the underlying data actually changed.
  const all = useMemo(() => view.data?.participants ?? [], [view.data]);
  const rows = useMemo(() => applyFilters(all, filters), [all, filters]);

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

  const paymentSelect = (
    r: OperationalParticipantDto,
    field: "accommodationStatus" | "transportStatus",
  ) => {
    const registrationId = r.registration.id;
    const pending =
      field === "accommodationStatus" ? pendingAccommodation : pendingTransport;
    const setPending =
      field === "accommodationStatus"
        ? setPendingAccommodation
        : setPendingTransport;
    return (
      <select
        className="w-full rounded-md border border-input bg-background px-2 py-1 text-sm"
        value={r.payment[field] ?? ""}
        disabled={pending.has(registrationId)}
        onChange={(e) => {
          setPending((prev) => new Set(prev).add(registrationId));
          // Send ONLY the one field this dropdown owns — omitting the other
          // field leaves it untouched server-side (the same guarantee InBusPage
          // relies on for transportStatus). Sending the empty option sends
          // `null`, clearing that field only.
          setPayment.mutate(
            {
              registrationId,
              [field]: (e.target.value || null) as PaymentStatus | null,
            },
            {
              onSettled: () =>
                setPending((prev) => {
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
  };

  const columns: OpsColumn<OperationalParticipantDto>[] = [
    {
      header: "КЛАС",
      className: "w-28",
      cell: (r) => (
        <div className="text-xs">
          <div>{r.registration.grade ?? "—"}</div>
          <div className="text-muted-foreground">
            {roleLabel(r.registration.participationRole)}
          </div>
        </div>
      ),
    },
    {
      header: "ИМЕ",
      cell: (r) => (
        <span className="font-semibold text-primary">
          {r.participant?.name ?? "—"}
        </span>
      ),
    },
    { header: "ПОЛ", className: "w-16", cell: (r) => r.participant?.gender ?? "—" },
    {
      header: "УЧИЛИЩЕ - ГРАД",
      cell: (r) =>
        r.school ? `${r.school.name} - ${r.school.settlement}` : "—",
    },
    { header: "СТАЯ", className: "w-24", cell: (r) => r.room?.label ?? "—" },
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
      header: "ПЛАЩАНЕ",
      className: "w-44",
      cell: (r) => paymentSelect(r, "accommodationStatus"),
    },
    {
      // Read-only: no accommodation endpoint writes transportationType
      // (spec §7 gap 11). Legacy edited this inline; we cannot.
      header: "ТРАНСПОРТ",
      cell: (r) =>
        r.registration.transportationType
          ? TRANSPORT_LABELS[r.registration.transportationType]
          : "—",
    },
    {
      header: "ПЛАЩАНЕ - ТРАНСПОРТ",
      className: "w-44",
      cell: (r) => paymentSelect(r, "transportStatus"),
    },
    {
      // Read-only: legacy's round toggle here was a call-status flag with no
      // backend counterpart (spec §7 gap 1). Render the arrival status as text.
      header: "СТАТУС",
      className: "w-32",
      cell: (r) => ARRIVAL_STATUS_LABELS[r.logistics.status],
    },
    {
      header: "ЩЕ ДОЙДЕ?",
      className: "w-28",
      cell: (r) => {
        const registrationId = r.registration.id;
        return (
          <button
            type="button"
            disabled={pendingAttendance.has(registrationId)}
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
            className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white transition-colors ${
              r.logistics.willAttend
                ? "bg-success hover:opacity-90"
                : "bg-destructive hover:opacity-90"
            }`}
          >
            {r.logistics.willAttend ? "✓" : "✕"}
          </button>
        );
      },
    },
  ];

  if (view.isLoading) return <Skeleton className="h-96 w-full" />;

  const t = view.data?.totals;

  return (
    <div>
      <PageTitle>Участници</PageTitle>

      {t ? (
        <div className="mt-3">
          <KpiChips
            chips={[
              { count: t.willAttend, label: "ще дойдат", tone: "bg-success/15 text-success" },
              {
                count: t.notComing,
                label: "няма да дойдат",
                tone: "bg-destructive/15 text-destructive",
              },
              {
                count: all.filter((r) => r.payment.accommodationStatus === "bank_transfer").length,
                label: "плащат по банка",
              },
              {
                count: all.filter((r) => r.payment.accommodationStatus === "cash").length,
                label: "плащат в брой",
              },
              {
                count: all.filter((r) => r.payment.accommodationStatus === "proforma").length,
                label: "плащат с проформа",
              },
              {
                count: all.filter((r) => r.payment.transportStatus === "bank_transfer").length,
                label: "транспорт по банка",
              },
              {
                count: all.filter((r) => r.payment.transportStatus === "cash").length,
                label: "транспорт в брой",
              },
              {
                count: all.filter((r) => r.payment.transportStatus === "proforma").length,
                label: "транспорт с проформа",
              },
            ]}
          />
        </div>
      ) : null}

      <FilterBar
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
          <option value={NO_HOTEL}>Без настаняване</option>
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
        columns={columns}
        rows={rows}
        rowKey={(r) => r.registration.id}
      />
    </div>
  );
}
