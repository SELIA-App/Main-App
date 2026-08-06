import { useMemo, useState } from "react";
import { useOperationalParticipants } from "@/application/accommodation";
import { useCategories } from "@/application/events";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { OpsTable, type OpsColumn } from "@/ui/components/accommodation/OpsTable";
import {
  ARRIVAL_STATUS_LABELS,
  TRANSPORT_LABELS,
  accommodationLabel,
  genderLabel,
  paymentLabel,
  roleLabel,
} from "@/ui/components/accommodation/labels";
import { matchesSearch } from "@/ui/lib/filtering";
import { downloadCsv, toCsv } from "@/ui/lib/csv";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";

/**
 * `Всички данни` — the flat read-only table.
 *
 * Legacy has 28 columns; five have no backing field in this API and are
 * omitted rather than rendered empty (spec §4.7): ХРАНА, ТЕНИСКА,
 * КОЙ ПЛАЩА, ТИП ПРИДРУЖИТЕЛ, СТАТУС НА ОБАЖДАНЕ. `НАСТАНЯВАНЕ` is NOT among
 * those five — it has a real backing field (`registration.accommodationType`)
 * and is rendered in its legacy position, between АВТОБУС and ХОТЕЛ (legacy's
 * intervening КОЙ ПЛАЩА is one of the five omitted). Legacy's ТИП ПРИДРУЖИТЕЛ
 * (родител / ръководител / самостоятелно) has no equivalent field here, so
 * this table shows the participant's own РОЛЯ instead — a different fact,
 * deliberately relabelled rather than mislabelled.
 *
 * IMPORTANT: the CSV export below reuses every column's `cell` renderer
 * directly, which only works because each one returns a plain string/number.
 * If a future column returns JSX, `toCsv` will silently coerce it to an empty
 * string and that column will export blank — keep every cell here
 * string-returning.
 */
export function AllDataPage() {
  const { eventId } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const categories = useCategories(eventId);
  const [search, setSearch] = useState("");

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

  const columns: OpsColumn<OperationalParticipantDto>[] = [
    { header: "ID", cell: (r) => r.registration.code },
    { header: "ИМЕ", cell: (r) => r.participant?.givenName ?? "—" },
    { header: "ПРЕЗИМЕ", cell: (r) => r.participant?.middleName ?? "—" },
    { header: "ФАМИЛИЯ", cell: (r) => r.participant?.familyName ?? "—" },
    { header: "УЧИЛИЩЕ", cell: (r) => r.school?.name ?? "—" },
    { header: "ГРАД", cell: (r) => r.school?.settlement ?? "—" },
    { header: "ТЕЛЕФОН", cell: (r) => r.participant?.phone ?? "—" },
    { header: "ИМЕЙЛ", cell: (r) => r.participant?.email ?? "—" },
    { header: "КАТЕГОРИЯ", cell: (r) => cat(r) },
    { header: "КЛАС", cell: (r) => r.registration.grade ?? "—" },
    { header: "ПОЛ", cell: (r) => genderLabel(r.participant?.gender ?? null) },
    { header: "ДАТА НА РАЖДАНЕ", cell: (r) => r.participant?.birthdate ?? "—" },
    { header: "РОЛЯ", cell: (r) => roleLabel(r.registration.participationRole) },
    { header: "ПРИДРУЖИТЕЛ", cell: (r) => r.guardian?.name ?? "—" },
    { header: "ТЕЛЕФОН НА ПРИДРУЖИТЕЛ", cell: (r) => r.guardian?.phone ?? "—" },
    { header: "ТИП ТРАНСПОРТ", cell: (r) => transport(r) },
    { header: "АВТОБУС", cell: (r) => r.bus?.name ?? "—" },
    {
      header: "НАСТАНЯВАНЕ",
      cell: (r) => accommodationLabel(r.registration.accommodationType),
    },
    { header: "ХОТЕЛ", cell: (r) => r.hotel?.name ?? "—" },
    { header: "СТАЯ", cell: (r) => r.room?.label ?? "—" },
    { header: "ГРУПА", cell: (r) => r.travelGroup?.name ?? "—" },
    { header: "ТИП ПЛАЩАНЕ", cell: (r) => paymentLabel(r.payment.accommodationStatus) },
    {
      header: "ТИП ПЛАЩАНЕ ЗА ТРАНСПОРТ",
      cell: (r) => paymentLabel(r.payment.transportStatus),
    },
    { header: "ЩЕ ДОЙДЕ", cell: (r) => (r.logistics.willAttend ? "Да" : "Не") },
    { header: "СТАТУС", cell: (r) => ARRIVAL_STATUS_LABELS[r.logistics.status] },
  ];

  // Gate on categories too, not just the participants view (matches
  // RegistryPage's convention): otherwise every КАТЕГОРИЯ cell (and, in the
  // CSV export, every category value) would briefly show "—" and flip to a
  // real name once the categories query settles later.
  if (view.isLoading || categories.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <PageTitle>Всички данни за участниците</PageTitle>
        <Button
          type="button"
          variant="secondary"
          onClick={() =>
            downloadCsv(
              "vsichki-danni.csv",
              toCsv(
                columns.map((c) => c.header),
                rows.map((r) =>
                  columns.map((c) => {
                    const v = c.cell(r);
                    return typeof v === "string" || typeof v === "number" ? v : "";
                  }),
                ),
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
