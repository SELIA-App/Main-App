import { useMemo, useState } from "react";
import { useOperationalParticipants } from "@/application/accommodation";
import { useCategories } from "@/application/events";
import { useMe } from "@/application/me";
import { useEventParticipants } from "@/application/registrations";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type { EventParticipant } from "@/core/entities";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { OpsTable, type OpsColumn } from "@/ui/components/accommodation/OpsTable";
import {
  ARRIVAL_STATUS_LABELS,
  BENEFACTOR_LABELS,
  DIET_LABELS,
  TRANSPORT_LABELS,
  TSHIRT_LABELS,
  accommodationLabel,
  genderLabel,
  paymentLabel,
  roleLabel,
} from "@/ui/components/accommodation/labels";
import { canManageRegistrations } from "@/ui/components/accommodation/scopes";
import { matchesSearch } from "@/ui/lib/filtering";
import { downloadCsv, toCsv } from "@/ui/lib/csv";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";

/**
 * `Всички данни` — the flat read-only table.
 *
 * Legacy has 28 columns. An earlier pass omitted five of them as "no backing
 * field" (spec §4.7), reading only the accommodation projection
 * (`useOperationalParticipants` — hotel/room/group/guardian/payment). That
 * was wrong for four of the five: `GET /events/:eventId/participants`
 * (`useEventParticipants`) returns the full registration entity, which does
 * carry `diet`, `tshirtSize` and `benefactorType`/`benefactorDetails`, plus
 * enough (`participationRole` + `guardianSubject`) to honestly infer an
 * escort type. Joined here by registration id — the same join
 * `ParticipantCardSheet`/`useParticipantActionsColumn` already do for the
 * ДЕЙСТВИЯ column's Детайли sheet:
 *
 * - **ХРАНА** ← `registration.diet`
 * - **ТЕНИСКА** ← `registration.tshirtSize`
 * - **КОЙ ПЛАЩА** ← `registration.benefactorType`, with `benefactorDetails`
 *   appended in parens when present (legacy showed a free-text note, e.g. a
 *   scholarship reference, alongside the payer type)
 * - **ТИП ПРИДРУЖИТЕЛ** — legacy's родител / ръководител / самостоятелно has
 *   no exact equivalent field, so `escortType()` below infers it from
 *   `participationRole` (teacher/director/chaperone → "Ръководител", parent
 *   → "Родител") and, for a student row, from whether `guardianSubject` is
 *   set (a guardian account manages the registration → "Родител"; none on
 *   file → "Самостоятелно"). This is an inference, not a literal legacy
 *   field, and is intentionally a different fact from the pre-existing РОЛЯ
 *   column (the participant's own `participationRole`, unrelabelled).
 *
 * Only **СТАТУС НА ОБАЖДАНЕ** genuinely has no backing field anywhere in this
 * API and stays omitted, not rendered empty. `НАСТАНЯВАНЕ` was never one of
 * the omitted five — it has a real backing field
 * (`registration.accommodationType`) and sits in its legacy position,
 * between АВТОБУС and КОЙ ПЛАЩА/ХОТЕЛ.
 *
 * The joined (`useEventParticipants`) data needs `manage:registrations`
 * (`canManageRegistrations`); every operational role holds it today, but the
 * four restored columns degrade to `—` per row rather than breaking if a
 * principal ever lacks it.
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
  const me = useMe();
  const mayManage = canManageRegistrations(me.data);
  const participants = useEventParticipants(eventId, mayManage);
  const [search, setSearch] = useState("");

  const fullById = useMemo(() => {
    const map = new Map<string, EventParticipant>();
    for (const p of participants.data ?? []) map.set(p.registration.id, p);
    return map;
  }, [participants.data]);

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

  // The four restored columns below all read off `fullById` (the joined
  // `useEventParticipants` registration), so each degrades to "—" per row
  // when the join hasn't resolved yet or the principal lacks
  // `manage:registrations` — never breaks, just shows unknown.
  const diet = (r: OperationalParticipantDto): string => {
    const d = fullById.get(r.registration.id)?.registration.diet;
    return d ? DIET_LABELS[d] : "—";
  };
  const tshirt = (r: OperationalParticipantDto): string => {
    const size = fullById.get(r.registration.id)?.registration.tshirtSize;
    return size ? TSHIRT_LABELS[size] : "—";
  };
  const benefactor = (r: OperationalParticipantDto): string => {
    const reg = fullById.get(r.registration.id)?.registration;
    if (!reg?.benefactorType) return "—";
    const label = BENEFACTOR_LABELS[reg.benefactorType];
    return reg.benefactorDetails ? `${label} (${reg.benefactorDetails})` : label;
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
    const full = fullById.get(r.registration.id);
    if (!full) return "—";
    return full.registration.guardianSubject ? "Родител" : "Самостоятелно";
  };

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
    { header: "ХРАНА", cell: (r) => diet(r) },
    { header: "ТЕНИСКА", cell: (r) => tshirt(r) },
    { header: "РОЛЯ", cell: (r) => roleLabel(r.registration.participationRole) },
    { header: "ПРИДРУЖИТЕЛ", cell: (r) => r.guardian?.name ?? "—" },
    { header: "ТИП ПРИДРУЖИТЕЛ", cell: (r) => escortType(r) },
    { header: "ТЕЛЕФОН НА ПРИДРУЖИТЕЛ", cell: (r) => r.guardian?.phone ?? "—" },
    { header: "ТИП ТРАНСПОРТ", cell: (r) => transport(r) },
    { header: "АВТОБУС", cell: (r) => r.bus?.name ?? "—" },
    {
      header: "НАСТАНЯВАНЕ",
      cell: (r) => accommodationLabel(r.registration.accommodationType),
    },
    { header: "КОЙ ПЛАЩА", cell: (r) => benefactor(r) },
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

  // Gate on categories and the joined registrations too, not just the
  // accommodation view (matches RegistryPage's convention): otherwise every
  // КАТЕГОРИЯ/ХРАНА/ТЕНИСКА/КОЙ ПЛАЩА/ТИП ПРИДРУЖИТЕЛ cell (and, in the CSV
  // export, every such value) would briefly show "—" and flip to a real
  // value once the slower query settles later.
  if (view.isLoading || categories.isLoading || participants.isLoading) {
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
