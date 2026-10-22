import { useMemo, useState } from "react";
import type { CellContext, ColumnDef } from "@tanstack/react-table";
import { useOperationalParticipants } from "@/application/accommodation";
import { useCategories, useSubcategoryNames } from "@/application/events";
import { useMe } from "@/application/me";
import { useEventParticipants } from "@/application/registrations";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type { EventParticipant } from "@/core/entities";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { OpsTable } from "@/ui/components/accommodation/OpsTable";
import {
  ARRIVAL_STATUS_LABELS,
  CALL_STATUS_LABELS,
  DIET_LABELS,
  TRANSPORT_LABELS,
  TSHIRT_LABELS,
  accommodationLabel,
  genderLabel,
  invoicesOf,
  type InvoiceDetails,
  payerSummary,
  paymentLabel,
  roleLabel,
} from "@/ui/components/accommodation/labels";
import { formatSofiaDate } from "@/lib/datetime";
import { canManageRegistrations } from "@/ui/components/accommodation/scopes";
import { matchesSearch } from "@/ui/lib/filtering";
import { downloadCsv, toCsv } from "@/ui/lib/csv";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";

const INVOICE_FIELDS: [label: string, key: keyof InvoiceDetails][] = [
  ["ФИРМА", "name"],
  ["ЕИК", "eik"],
  ["ДДС №", "vat"],
  ["МОЛ", "mol"],
  ["АДРЕС", "address"],
];

/** One service's five invoice columns, e.g. `ФАКТУРА ТРАНСПОРТ – ЕИК`. */
function invoiceColumns(
  service: string,
  invoice: (r: OperationalParticipantDto) => InvoiceDetails | null,
): ColumnDef<OperationalParticipantDto>[] {
  return INVOICE_FIELDS.map(([label, key]) => ({
    header: `ФАКТУРА ${service} – ${label}`,
    accessorFn: (r) => invoice(r)?.[key] ?? "—",
    cell: (info) => info.getValue<string>(),
  }));
}

/**
 * Reads a column's declared header. Every column below uses a plain string
 * header, but `ColumnDef.header` also admits a render function — narrowed
 * rather than cast so a future function header degrades to `""` instead of
 * type-erroring.
 */
function headerText(column: ColumnDef<OperationalParticipantDto>): string {
  return typeof column.header === "string" ? column.header : "";
}

/**
 * Reads a column's value via its `accessorFn` directly (never via `cell` —
 * see the file docblock). `row.getValue(columnId)` would work too once the
 * row is materialized by a `Table` instance; calling the accessor directly
 * is equivalent here since this file builds the CSV from the same `rows`
 * array it hands to `OpsTable`, not from that table's own row model.
 *
 * The `"accessorFn" in column` guard is required, not decorative: `accessorFn`
 * only exists on the accessor-column branch of the `ColumnDef` union (a pure
 * display column, like `ДЕЙСТВИЯ` elsewhere in this module, has no such
 * property at all), so TypeScript won't allow reading it without first
 * narrowing to that branch.
 */
function accessorText(
  column: ColumnDef<OperationalParticipantDto>,
  row: OperationalParticipantDto,
): string {
  if (!("accessorFn" in column)) return "";
  const value = column.accessorFn(row, 0);
  return typeof value === "string" ? value : "";
}

/**
 * `Всички данни` — the flat read-only table.
 *
 * Legacy has 28 columns. An earlier pass omitted five of them as "no backing
 * field" (spec §4.7), reading only the accommodation projection
 * (`useOperationalParticipants` — hotel/room/group/guardian/payment). That
 * was wrong: `GET /events/:eventId/participants`
 * (`useEventParticipants`) returns the full registration entity, which does
 * carry `diet` and `tshirtSize`, plus enough (`participationRole` + `guardianSubject`) to honestly infer an
 * escort type. Joined here by registration id — the same join
 * `ParticipantCardSheet`/`useParticipantActionsColumn` already do for the
 * ДЕЙСТВИЯ column's Детайли sheet:
 *
 * - **ХРАНА** ← `registration.diet`
 * - **ТЕНИСКА** ← `registration.tshirtSize`
 * - **ТИП ПРИДРУЖИТЕЛ** — legacy's родител / ръководител / самостоятелно has
 *   no exact equivalent field, so `escortType()` below infers it from
 *   `participationRole` (teacher/director/chaperone → "Ръководител", parent
 *   → "Родител", driver → "Шофьор на групата") and, for a student row, from whether `guardianSubject` is
 *   set (a guardian account manages the registration → "Родител"; none on
 *   file → "Самостоятелно"). This is an inference, not a literal legacy
 *   field, and is intentionally a different fact from the pre-existing РОЛЯ
 *   column (the participant's own `participationRole`, unrelabelled).
 *
 * These read straight off the accommodation projection (no join needed):
 *
 * - **КОЙ ПЛАЩА** ← `registration.payment` (the register form's payer
 *   answers — see `payerSummary`), in its legacy position between
 *   НАСТАНЯВАНЕ and ХОТЕЛ; the **ФАКТУРА НАСТАНЯВАНЕ – …** and **ФАКТУРА
 *   ТРАНСПОРТ – …** columns ← the invoice details in the same JSON
 *   (`invoicesOf`) — the form collects them per service, so two companies
 *   can be named; a shared answer fills both sets
 * - **ПОДКАТЕГОРИЯ** ← `registration.subcategoryId`, named via the event's
 *   categories' subcategory lists
 * - **СТАТУС НА ОБАЖДАНЕ** / **БЕЛЕЖКА** ← `logistics.callStatus` /
 *   `logistics.note` (staff-only)
 * - **ДАТА НА РЕГИСТРАЦИЯ** ← `registration.createdAt`, Europe/Sofia
 *
 * The joined (`useEventParticipants`) data needs `events:admin`
 * (`canManageRegistrations`), which only the Organizer / Admin role holds —
 * for the hotel/bus/arrivals desks the joined columns degrade to `—` per row
 * rather than breaking.
 *
 * CSV contract: every column below declares an `accessorFn` returning the
 * plain string that both the cell and the export show. The cell renders it
 * via `info.getValue<string>()` (so rendering is free to diverge from the
 * accessor later — a richer cell wouldn't blank the export), and the CSV
 * export reads the same accessor directly (`accessorText` below), never the
 * `cell` renderer. That is what makes the export immune to a future column
 * whose `cell` renders JSX — unlike the old scheme, where the export called
 * `cell` and would have silently exported an empty string for such a column.
 */
export function AllDataPage() {
  const { eventId } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const categories = useCategories(eventId);
  const me = useMe();
  const mayManage = canManageRegistrations(me.data);
  const participants = useEventParticipants(eventId, mayManage);
  const [search, setSearch] = useState("");

  const fullById = useMemo(() => {
    const map = new Map<string, EventParticipant>();
    for (const p of participants.data ?? []) map.set(p.registration.id, p);
    return map;
  }, [participants.data]);

  const subcategoryName = useSubcategoryNames(
    (categories.data ?? []).map((c) => c.id),
  );

  const categoryName = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories.data ?? []) map.set(c.id, c.name);
    return map;
  }, [categories.data]);

  const rows = useMemo(
    () =>
      (view.data?.participants ?? []).filter((r) => matchesSearch(r, search)),
    [view.data, search],
  );

  const cat = (r: OperationalParticipantDto) =>
    r.registration.categoryId
      ? categoryName.get(r.registration.categoryId) ?? "—"
      : "—";
  const transport = (r: OperationalParticipantDto) =>
    r.registration.transportationType
      ? TRANSPORT_LABELS[r.registration.transportationType]
      : "—";

  // The three restored columns below all read off `fullById` (the joined
  // `useEventParticipants` registration), so each degrades to "—" per row
  // when the join hasn't resolved yet or the principal lacks
  // `events:admin` — never breaks, just shows unknown.
  const diet = (r: OperationalParticipantDto): string => {
    const d = fullById.get(r.registration.id)?.registration.diet;
    return d ? DIET_LABELS[d] : "—";
  };
  const tshirt = (r: OperationalParticipantDto): string => {
    const size = fullById.get(r.registration.id)?.registration.tshirtSize;
    return size ? TSHIRT_LABELS[size] : "—";
  };
  // Inference, not a literal legacy field — see the file docblock. Teacher/
  // director/chaperone rows are themselves the group's leader; a parent row
  // is themselves the parent; a student row falls back to whether a
  // guardian account is on file (`guardianSubject`), the closest honest
  // proxy this API has for "accompanied by a parent" vs "самостоятелно".
  // Needs the join for the student case, so degrades to "—" (not a guess)
  // when it hasn't resolved.
  const escortType = (r: OperationalParticipantDto): string => {
    const role = r.registration.participationRole;
    if (role === "parent") return "Родител";
    if (role === "teacher" || role === "director" || role === "chaperone") {
      return "Ръководител";
    }
    // Legacy listed the group's driver as its own type, not as a leader.
    if (role === "driver") return roleLabel(role);
    const full = fullById.get(r.registration.id);
    if (!full) return "—";
    return full.registration.guardianSubject ? "Родител" : "Самостоятелно";
  };

  // Every column's `cell` renders `info.getValue<string>()` — the exact value
  // its own `accessorFn` produced — so the two can never disagree; see the
  // file docblock for why that matters for the CSV export below.
  const asText = (info: CellContext<OperationalParticipantDto, unknown>) =>
    info.getValue<string>();

  const columns: ColumnDef<OperationalParticipantDto>[] = [
    { header: "ID", accessorFn: (r) => r.registration.code, cell: asText },
    {
      header: "ИМЕ",
      accessorFn: (r) => r.participant?.givenName ?? "—",
      cell: asText,
    },
    {
      header: "ПРЕЗИМЕ",
      accessorFn: (r) => r.participant?.middleName ?? "—",
      cell: asText,
    },
    {
      header: "ФАМИЛИЯ",
      accessorFn: (r) => r.participant?.familyName ?? "—",
      cell: asText,
    },
    { header: "УЧИЛИЩЕ", accessorFn: (r) => r.school?.name ?? "—", cell: asText },
    {
      header: "ГРАД",
      accessorFn: (r) => r.school?.settlement ?? "—",
      cell: asText,
    },
    {
      header: "ТЕЛЕФОН",
      accessorFn: (r) => r.participant?.phone ?? "—",
      cell: asText,
    },
    {
      header: "ИМЕЙЛ",
      accessorFn: (r) => r.participant?.email ?? "—",
      cell: asText,
    },
    { header: "КАТЕГОРИЯ", accessorFn: (r) => cat(r), cell: asText },
    {
      header: "ПОДКАТЕГОРИЯ",
      accessorFn: (r) =>
        r.registration.subcategoryId
          ? subcategoryName.names.get(r.registration.subcategoryId) ?? "—"
          : "—",
      cell: asText,
    },
    {
      header: "КЛАС",
      accessorFn: (r) => String(r.registration.grade ?? "—"),
      cell: asText,
    },
    {
      header: "ПОЛ",
      accessorFn: (r) => genderLabel(r.participant?.gender ?? null),
      cell: asText,
    },
    {
      header: "ДАТА НА РАЖДАНЕ",
      accessorFn: (r) => r.participant?.birthdate ?? "—",
      cell: asText,
    },
    { header: "ХРАНА", accessorFn: (r) => diet(r), cell: asText },
    { header: "ТЕНИСКА", accessorFn: (r) => tshirt(r), cell: asText },
    {
      header: "РОЛЯ",
      accessorFn: (r) => roleLabel(r.registration.participationRole),
      cell: asText,
    },
    {
      header: "ПРИДРУЖИТЕЛ",
      accessorFn: (r) => r.guardian?.name ?? "—",
      cell: asText,
    },
    { header: "ТИП ПРИДРУЖИТЕЛ", accessorFn: (r) => escortType(r), cell: asText },
    {
      header: "ТЕЛЕФОН НА ПРИДРУЖИТЕЛ",
      accessorFn: (r) => r.guardian?.phone ?? "—",
      cell: asText,
    },
    { header: "ТИП ТРАНСПОРТ", accessorFn: (r) => transport(r), cell: asText },
    { header: "АВТОБУС", accessorFn: (r) => r.bus?.name ?? "—", cell: asText },
    {
      header: "НАСТАНЯВАНЕ",
      accessorFn: (r) => accommodationLabel(r.registration.accommodationType),
      cell: asText,
    },
    {
      header: "КОЙ ПЛАЩА",
      accessorFn: (r) => payerSummary(r.registration.payment),
      cell: asText,
    },
    { header: "ХОТЕЛ", accessorFn: (r) => r.hotel?.name ?? "—", cell: asText },
    { header: "СТАЯ", accessorFn: (r) => r.room?.label ?? "—", cell: asText },
    {
      header: "ГРУПА",
      accessorFn: (r) => r.travelGroup?.name ?? "—",
      cell: asText,
    },
    {
      header: "ТИП ПЛАЩАНЕ",
      accessorFn: (r) => paymentLabel(r.payment.accommodationStatus),
      cell: asText,
    },
    {
      header: "ТИП ПЛАЩАНЕ ЗА ТРАНСПОРТ",
      accessorFn: (r) => paymentLabel(r.payment.transportAdvanceStatus),
      cell: asText,
    },
    {
      header: "ПЛАЩАНЕ В АВТОБУСА",
      accessorFn: (r) => paymentLabel(r.payment.transportOnBusStatus),
      cell: asText,
    },
    {
      header: "ЩЕ ДОЙДЕ",
      accessorFn: (r) => (r.logistics.willAttend ? "Да" : "Не"),
      cell: asText,
    },
    {
      header: "СТАТУС",
      accessorFn: (r) => ARRIVAL_STATUS_LABELS[r.logistics.status],
      cell: asText,
    },
    {
      header: "СТАТУС НА ОБАЖДАНЕ",
      accessorFn: (r) => CALL_STATUS_LABELS[r.logistics.callStatus],
      cell: asText,
    },
    {
      header: "БЕЛЕЖКА",
      accessorFn: (r) => r.logistics.note ?? "—",
      cell: asText,
    },
    {
      header: "ДАТА НА РЕГИСТРАЦИЯ",
      accessorFn: (r) => formatSofiaDate(r.registration.createdAt),
      cell: asText,
    },
    ...invoiceColumns("НАСТАНЯВАНЕ", (r) => invoicesOf(r.registration.payment).accommodation),
    ...invoiceColumns("ТРАНСПОРТ", (r) => invoicesOf(r.registration.payment).transport),
  ];

  // Gate on categories and the joined registrations too, not just the
  // accommodation view (matches RegistryPage's convention): otherwise every
  // КАТЕГОРИЯ/ХРАНА/ТЕНИСКА/ТИП ПРИДРУЖИТЕЛ cell (and, in the CSV
  // export, every such value) would briefly show "—" and flip to a real
  // value once the slower query settles later.
  if (
    view.isLoading ||
    categories.isLoading ||
    subcategoryName.isLoading ||
    participants.isLoading
  ) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <div>
      {/* `flex-wrap`: below ~340px the title and the export button no
          longer fit on one line, and without wrapping the row pushed the
          whole page into horizontal scroll — the table has its own
          scroller and must be the only thing that scrolls sideways. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>Всички данни за участниците</PageTitle>
        <Button
          type="button"
          variant="secondary"
          onClick={() =>
            downloadCsv(
              "vsichki-danni.csv",
              toCsv(
                columns.map(headerText),
                rows.map((r) => columns.map((c) => accessorText(c, r))),
              ),
            )
          }
        >
          Експорт CSV
        </Button>
      </div>

      <div className="my-4">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Търси..."
        />
      </div>

      <OpsTable columns={columns} rows={rows} rowKey={(r) => r.registration.id} />
    </div>
  );
}
