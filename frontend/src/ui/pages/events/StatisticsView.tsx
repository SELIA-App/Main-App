import { Fragment, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown } from "lucide-react";
import { useOperationalParticipants } from "@/application/accommodation";
import { useCategories } from "@/application/events";
import { useMe } from "@/application/me";
import { useEventParticipants } from "@/application/registrations";
import { useTransportOptions } from "@/application/transportOptions";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import { useQueries } from "@tanstack/react-query";
import { qk } from "@/application/queryKeys";
import { gateways } from "@/services/container";
import type { CategoryDto, EventParticipant, SubcategoryDto, TransportOptionGroupDto } from "@/core/entities";
import type {
  OperationalParticipantDto,
  PaymentField,
} from "@/core/entities/accommodation";
import {
  TSHIRT_SIZES,
  type Diet,
  type OrganizedTransportationType,
  type TransportationType,
  type TshirtGender,
  type TshirtSize,
} from "@/core/entities/registration";
import {
  GENDER_LABELS,
  PAYMENT_STATUS_LABELS,
  TRANSPORT_ONLY_PAYMENT_STATUSES,
  TSHIRT_LABELS,
} from "@/ui/components/accommodation/labels";
import { canManageRegistrations } from "@/ui/components/accommodation/scopes";
import { formatSofiaDate, sofiaDayKey } from "@/lib/datetime";
import { DonutStat, UNKNOWN_SLICE_COLOR } from "@/ui/components/accommodation/DonutStat";
import { ChartDataBlock } from "@/ui/components/charts/ChartDataBlock";
import { PieStat } from "@/ui/components/charts/PieStat";
import {
  HOTEL_COLORS,
  MEAT_COLOR,
  OWN_ACCOMMODATION_COLOR,
  UNPLACED_COLOR,
  VEGETARIAN_COLOR,
  colorize,
  rampColor,
} from "@/ui/lib/chartColors";
import { RegistrationTimelineChart } from "@/ui/components/accommodation/RegistrationTimelineChart";
import { PageTitle, SectionLabel } from "@/ui/components/ui/typography";
import { additionalCategoryLines } from "@/ui/lib/additionalCategoryStats";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { Input } from "@/ui/components/ui/input";

const NO_DIET = "Неуточнена";
/** Chose organized accommodation but has not been assigned a hotel yet. */
const NO_HOTEL_SECTION = "За настаняване";
/** Chose to arrange their own accommodation. */
const OWN_ACCOMMODATION_SECTION = "Без настаняване (собствено)";

/** Unspecified-settlement bucket, matching the sibling cards' convention of
 * an explicit unknown bucket (`Без автобус`, `Неуточнен`) rather than
 * silently dropping the row. */
const UNKNOWN_CITY = "Неуточнен";
/** Column label for a row with no numeric `registration.grade`. */
const UNKNOWN_GRADE = "—";
/** Grades offered by the registration form by default. Keep them visible in
 * statistics even when a particular grade has no registrations yet. */
const STANDARD_GRADES = [7, 8, 9, 10, 11, 12] as const;

function gradeCountMap(): Map<number | null, number> {
  return new Map(STANDARD_GRADES.map((grade) => [grade, 0]));
}

function hotelRank(name: string): number {
  const normalized = name.toLowerCase();
  if (normalized.includes("бета")) return 1;
  if (normalized.includes("алфа")) return 2;
  if (normalized.includes("гама")) return 3;
  return 100;
}

function compareHotels(a: string, b: string): number {
  const rankA = hotelRank(a);
  const rankB = hotelRank(b);
  if (rankA !== rankB) return rankA - rankB;
  return a.localeCompare(b, "bg");
}

function tshirtSizeOf(
  fullById: Map<string, EventParticipant>,
  r: OperationalParticipantDto,
): TshirtSize | null {
  return fullById.get(r.registration.id)?.registration.tshirtSize ?? null;
}

function dietOf(
  fullById: Map<string, EventParticipant>,
  r: OperationalParticipantDto,
): Diet | null {
  return fullById.get(r.registration.id)?.registration.diet ?? null;
}

type SizeBucket = { total: number; male: number; female: number; unspecified: number };

function emptySizeBucket(): SizeBucket {
  return { total: 0, male: 0, female: 0, unspecified: 0 };
}

/**
 * Per-size, per-gender counts for the `По размери` card (spec §4.8): legacy
 * shows a count plus a gender split per size, e.g. `XS: 21 (М: 2, Ж: 19)`.
 * All three gender buckets are always present (even at 0) so `total` always
 * equals `male + female + unspecified` — a row with no Logto gender claim
 * (every seeded row locally, per Task 11 finding #4/#6) still counts toward
 * the section's `Общо`; it just lands in `unspecified` instead of vanishing
 * from the split.
 */
function tshirtBreakdown(
  rows: OperationalParticipantDto[],
  fullById: Map<string, EventParticipant>,
): Record<TshirtSize | "unspecified", SizeBucket> {
  const counts: Record<TshirtSize | "unspecified", SizeBucket> = {
    xs: emptySizeBucket(),
    s: emptySizeBucket(),
    m: emptySizeBucket(),
    l: emptySizeBucket(),
    xl: emptySizeBucket(),
    xxl: emptySizeBucket(),
    unspecified: emptySizeBucket(),
  };
  for (const r of rows) {
    const bucket = counts[tshirtSizeOf(fullById, r) ?? "unspecified"];
    bucket.total += 1;
    const gender = r.participant?.gender;
    if (gender === "male") bucket.male += 1;
    else if (gender === "female") bucket.female += 1;
    else bucket.unspecified += 1;
  }
  return counts;
}

/**
 * Per-diet counts for the `По тип храна` card, with an explicit unrecorded
 * bucket (`NO_DIET`) consistent with this page's other unknown buckets
 * (`Без автобус`, city's `Неуточнен`).
 */
function dietBreakdown(
  rows: OperationalParticipantDto[],
  fullById: Map<string, EventParticipant>,
): Record<Diet | "unspecified", number> {
  const counts: Record<Diet | "unspecified", number> = {
    omnivore: 0,
    no_pork: 0,
    vegetarian: 0,
    unspecified: 0,
  };
  for (const r of rows) {
    counts[dietOf(fullById, r) ?? "unspecified"] += 1;
  }
  return counts;
}

/**
 * `Статистики`.
 *
 * An earlier pass omitted legacy's `По размери` and `По тип храна` sections
 * as unbuildable, reading only the accommodation projection
 * (`useOperationalParticipants`). That was wrong: `GET
 * /events/:eventId/participants` (`useEventParticipants`) returns the full
 * registration entity, which carries `tshirtSize` and `diet`. Joined here by
 * registration id (`fullById`) — the same join `ParticipantCardSheet`/
 * `useParticipantActionsColumn`/`AllDataPage` already do. Gender, unlike
 * size/diet, was never one of the omitted fields — it comes straight off the
 * accommodation projection's own `participant.gender` and needed no join.
 * The registration timeline (`Регистрации по дни`) counts rows per Europe/
 * Sofia calendar day of `registration.createdAt`, which the accommodation
 * projection carries on every row — no join needed.
 *
 * The joined data needs `events:admin` (`canManageRegistrations`),
 * which only the Organizer / Admin role holds, so for the hotel/bus/arrivals
 * desks `По размери`/`По тип храна` degrade to an all-"Без размер"/all-"Неуточнена" reading rather than
 * breaking if a principal ever lacks it (same "—"-on-missing-data contract
 * as the rest of this module).
 *
 * The per-hotel breakdown (`hotelGroups` below) groups participants by their
 * assigned hotel. Participants who asked for organized accommodation but have
 * no hotel (not yet placed, or moved out by hand) get a "За настаняване"
 * section, separate from the
 * self-arranged "Без настаняване (собствено)".
 */
export function StatisticsPage({ eventId: propEventId }: { eventId?: string } = {}) {
  const operational = useOperationalEvent();
  const eventId = propEventId ?? operational.eventId;
  const view = useOperationalParticipants(eventId);
  const categories = useCategories(eventId);
  const subcategoryQueries = useQueries({
    queries: (categories.data ?? []).map((cat) => ({
      queryKey: qk.subcategories(cat.id),
      queryFn: () => gateways.categories.listSubcategories(cat.id),
      enabled: Boolean(cat.id),
    })),
  });

  const subcategoriesByCategory = useMemo(() => {
    const map = new Map<string, SubcategoryDto[]>();
    (categories.data ?? []).forEach((cat, index) => {
      const q = subcategoryQueries[index];
      if (q?.data) {
        map.set(cat.id, q.data);
      }
    });
    return map;
  }, [categories.data, subcategoryQueries]);

  const me = useMe();
  const mayManage = canManageRegistrations(me.data);
  const participants = useEventParticipants(eventId, mayManage);
  const transportOptions = useTransportOptions(eventId);

  const fullById = useMemo(() => {
    const map = new Map<string, EventParticipant>();
    for (const p of participants.data ?? []) map.set(p.registration.id, p);
    return map;
  }, [participants.data]);

  // Memoized (not a plain `?? []`) so it's a stable reference across renders —
  // otherwise `hotelGroups`/`cities` below would recompute on every render
  // regardless of whether the underlying data actually changed (same
  // reasoning as ParticipantsPage's `all`).
  const all = useMemo(() => view.data?.participants ?? [], [view.data]);

  const hotelGroups = useMemo(() => {
    const map = new Map<string, OperationalParticipantDto[]>();
    map.set("Общо за всички хотели", all);
    for (const r of all) {
      if (r.hotel?.name) {
        const list = map.get(r.hotel.name) ?? [];
        list.push(r);
        map.set(r.hotel.name, list);
      } else {
        const key =
          r.registration.accommodationType === "organized"
            ? NO_HOTEL_SECTION
            : OWN_ACCOMMODATION_SECTION;
        const list = map.get(key) ?? [];
        list.push(r);
        map.set(key, list);
      }
    }
    return [...map];
  }, [all]);



  // Objects rather than tuples: `CityStatsTable` sorts via TanStack Table's
  // `accessorKey`, which needs named fields to key off. No longer pre-sorted
  // here — the table's own `initialState.sorting` (desc by count) reproduces
  // the old default order, and the user can re-sort by clicking a header.
  const cities = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of all) {
      const c = r.school?.settlement ?? UNKNOWN_CITY;
      map.set(c, (map.get(c) ?? 0) + 1);
    }
    return [...map].map(([city, count]) => ({ city, count }));
  }, [all]);

  const schools = useMemo(() => {
    const map = new Map<string, SchoolStat>();
    for (const row of all) {
      const school = row.school;
      const key = school?.id ?? "unknown";
      const current = map.get(key);
      if (current) {
        current.count += 1;
      } else {
        map.set(key, {
          city: school?.settlement ?? UNKNOWN_CITY,
          school: school?.name ?? "Неуточнено училище",
          count: 1,
        });
      }
    }
    return [...map.values()];
  }, [all]);

  // Oldest day first, with a running total — legacy's timeline read top to
  // bottom as the registration campaign progressed. Days with no
  // registrations are simply absent (not zero-filled).
  const timeline = useMemo(() => {
    const map = new Map<string, { date: string; count: number }>();
    for (const r of all) {
      const key = sofiaDayKey(r.registration.createdAt);
      const entry = map.get(key);
      if (entry) entry.count += 1;
      else map.set(key, { date: formatSofiaDate(r.registration.createdAt), count: 1 });
    }
    const days = [...map].sort(([a], [b]) => a.localeCompare(b));
    const result: { date: string; count: number; cumulative: number }[] = [];
    for (const [, { date, count }] of days) {
      const previous = result.at(-1)?.cumulative ?? 0;
      result.push({ date, count, cumulative: previous + count });
    }
    return result;
  }, [all]);

  // One section open at a time, so the numbers on screen are never mixed up;
  // the event's own summary first.
  const [openSection, setOpenSection] = useState<string | null>(EVENT_SECTION);
  const toggle = (key: string) => () =>
    setOpenSection((current) => (current === key ? null : key));

  const BOTTOM_HOTEL_SECTION_NAMES = useMemo(
    () => [NO_HOTEL_SECTION, OWN_ACCOMMODATION_SECTION] as const,
    [],
  );

  const totalHotelGroup = useMemo(
    () => hotelGroups.find(([name]) => name === "Общо за всички хотели"),
    [hotelGroups],
  );

  const regularHotelGroups = useMemo(
    () =>
      hotelGroups
        .filter(
          ([name]) =>
            name !== "Общо за всички хотели" &&
            !BOTTOM_HOTEL_SECTION_NAMES.includes(
              name as (typeof BOTTOM_HOTEL_SECTION_NAMES)[number],
            ),
        )
        .sort(([a], [b]) => compareHotels(a, b)),
    [hotelGroups, BOTTOM_HOTEL_SECTION_NAMES],
  );

  const bottomHotelGroups = useMemo(() => {
    const map = new Map(hotelGroups);
    return BOTTOM_HOTEL_SECTION_NAMES.flatMap((name) => {
      const rows = map.get(name);
      return rows ? [[name, rows] as [string, OperationalParticipantDto[]]] : [];
    });
  }, [hotelGroups, BOTTOM_HOTEL_SECTION_NAMES]);

  // Gate on categories and the joined registrations too, not just the
  // accommodation view (matches RegistryPage's/AllDataPage's convention):
  // otherwise the category × grade matrix (and, now, По размери/По тип
  // храна) would briefly render with every value falling back to its
  // unknown bucket and flip to real data once the slower query settles.
  const isSubcategoriesLoading = subcategoryQueries.some((q) => q.isLoading);
  if (
    !eventId ||
    view.isLoading ||
    categories.isLoading ||
    participants.isLoading ||
    transportOptions.isLoading ||
    isSubcategoriesLoading
  ) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-6">
        <div>
          <PageTitle>Статистика</PageTitle>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Най-важните оперативни данни на едно място
          </p>
        </div>
        <div className="mt-3 rounded-xl border border-primary/30 bg-primary/10 px-5 py-4 text-right shadow-sm">
          <div className="text-xs font-bold uppercase tracking-[0.08em] text-primary">Общо участници</div>
          <div className="mt-1 text-5xl font-black leading-none text-primary tabular-nums sm:text-6xl">{all.length}</div>
        </div>
      </div>

      <StatSection
        title="Общо за състезанието"
        count={all.length}
        open={openSection === EVENT_SECTION}
        onToggle={toggle(EVENT_SECTION)}
      >
        <EventSummary
          rows={all}
          fullById={fullById}
          hotelGroups={hotelGroups}
          categories={categories.data ?? []}
          subcategoriesByCategory={subcategoriesByCategory}
          transportGroups={transportOptions.data ?? []}
        />
      </StatSection>

      {[...(totalHotelGroup ? [totalHotelGroup] : []), ...regularHotelGroups, ...bottomHotelGroups].map(
        ([name, rows]) => (
          <HotelSection
            key={name}
            name={name}
            rows={rows}
            open={openSection === name}
            onToggle={toggle(name)}
            fullById={fullById}
            categories={categories.data ?? []}
            subcategoriesByCategory={subcategoriesByCategory}
          />
        ),
      )}

      <StatSection
        title="Детайли"
        open={openSection === DETAILS_SECTION}
        onToggle={toggle(DETAILS_SECTION)}
      >
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-2">
              <h3 className="inline-flex items-baseline gap-2 text-lg font-bold">
                <span>Населени места</span>
                <span className="text-sm font-semibold tabular-nums text-muted-foreground">
                  ({cities.length})
                </span>
              </h3>
              <CityStatsTable data={cities} />
            </div>

            <div className="space-y-2">
              <h3 className="inline-flex items-baseline gap-2 text-lg font-bold">
                <span>Училища</span>
                <span className="text-sm font-semibold tabular-nums text-muted-foreground">
                  ({schools.length})
                </span>
              </h3>
              <SchoolStatsTable data={schools} />
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="inline-flex items-baseline gap-2 text-lg font-bold">
              <span>Регистрации по дни</span>
              <span className="text-sm font-semibold tabular-nums text-muted-foreground">
                ({timeline.length})
              </span>
            </h3>
            <RegistrationTimeline data={timeline} />
          </div>

          <div className="space-y-2">
            <h3 className="text-lg font-bold">По начин на плащане</h3>
            <PaymentStatsTable rows={all} />
          </div>
        </div>
      </StatSection>
    </div>
  );
}

/** Keys of the sections that are not a hotel's (hotel sections use its name). */
const EVENT_SECTION = "__event__";
const DETAILS_SECTION = "__details__";

/** A collapsible block of the page, its heading the toggle. */
function StatSection({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  title: string;
  /** Participants in it, as a chip beside the heading. */
  count?: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border/70 bg-card/40 transition-colors hover:border-border">
      <SectionLabel className="normal-case text-2xl font-extrabold tracking-tight sm:text-3xl">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="group flex w-full cursor-pointer items-center justify-between gap-4 p-4 text-left transition-colors hover:bg-muted/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring sm:p-5"
        >
          <span className="flex flex-wrap items-center gap-3">
            <span className="text-foreground transition-colors group-hover:text-primary">{title}</span>
            {count !== undefined ? (
              <span className="inline-flex items-center rounded-full border border-border/80 bg-muted/80 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground shadow-xs">
                {count} {count === 1 ? "участник" : "участника"}
              </span>
            ) : null}
          </span>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border/60 bg-background/80 text-muted-foreground shadow-xs transition-colors group-hover:border-primary/40 group-hover:bg-primary/10 group-hover:text-primary">
            <ChevronDown
              className={`size-4.5 transition-transform duration-200 ${
                open ? "rotate-180 text-primary" : ""
              }`}
            />
          </span>
        </button>
      </SectionLabel>
      {open ? <div className="border-t border-border/60 p-4 sm:p-5">{children}</div> : null}
    </section>
  );
}

function HotelSection({
  name,
  rows,
  open,
  onToggle,
  fullById,
  categories,
  subcategoriesByCategory,
}: {
  name: string;
  rows: OperationalParticipantDto[];
  open: boolean;
  onToggle: () => void;
  fullById: Map<string, EventParticipant>;
  categories: CategoryDto[];
  subcategoriesByCategory: Map<string, SubcategoryDto[]>;
}) {
  const male = rows.filter((r) => r.participant?.gender === "male").length;
  const female = rows.filter((r) => r.participant?.gender === "female").length;

  const buses = new Map<string, number>();
  for (const r of rows) {
    const k = r.bus?.name ?? "Без разпределен автобус";
    buses.set(k, (buses.get(k) ?? 0) + 1);
  }

  const sizes = tshirtBreakdown(rows, fullById);
  const diets = dietBreakdown(rows, fullById);

  return (
    <StatSection title={name} count={rows.length} open={open} onToggle={onToggle}>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Общо">
          <p className="text-3xl font-semibold">{rows.length}</p>
        </StatCard>

        <StatCard title="По пол">
          <DonutStat
            slices={[
              { label: GENDER_LABELS.male, value: male, color: "var(--chart-1)" },
              { label: GENDER_LABELS.female, value: female, color: "var(--chart-2)" },
            ]}
          />
        </StatCard>

        <StatCard title="По размери">
          <dl className="space-y-1 text-sm">
            {TSHIRT_SIZES.map((size) => (
              <SizeRow key={size} label={TSHIRT_LABELS[size]} bucket={sizes[size]} />
            ))}
          </dl>
        </StatCard>

        <StatCard title="Храна">
          <DonutStat
            slices={[
              {
                label: "Месо",
                value: diets.omnivore + diets.no_pork,
                color: MEAT_COLOR,
              },
              { label: "Вегетарианско", value: diets.vegetarian, color: VEGETARIAN_COLOR },
              { label: NO_DIET, value: diets.unspecified, color: UNKNOWN_SLICE_COLOR },
            ]}
          />
        </StatCard>

        <StatCard title="Разпределение по автобус">
          <dl className="space-y-1 text-sm">
            {[...buses].map(([k, v]) => (
              <Row key={k} label={k} value={v} />
            ))}
          </dl>
        </StatCard>

        <StatCard title="Категории и класове" className="md:col-span-2 xl:col-span-4">
          <CategoryGradeTable
            rows={rows}
            categories={categories}
            subcategoriesByCategory={subcategoriesByCategory}
          />
        </StatCard>
      </div>
    </StatSection>
  );
}

/**
 * Registrations per calendar day: legacy's line chart, then the exact numbers
 * as a table with an inline CSS bar.
 */
function RegistrationTimeline({
  data,
}: {
  data: { date: string; count: number; cumulative: number }[];
}) {
  const max = Math.max(1, ...data.map((d) => d.count));
  if (data.length === 0) {
    return <p className="text-sm text-muted-foreground">Няма регистрации.</p>;
  }
  return (
    <div className="space-y-3">
      <RegistrationTimelineChart data={data} />
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted">
            <tr>
              <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">
                Дата
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">
                Бройка
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">
                Общо до момента
              </th>
              <th className="w-1/2 px-3 py-2" aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.date} className="border-t border-border">
                <td className="px-3 py-2 tabular-nums">{d.date}</td>
                <td className="px-3 py-2 font-medium tabular-nums">{d.count}</td>
                <td className="px-3 py-2 tabular-nums text-muted-foreground">
                  {d.cumulative}
                </td>
                <td className="px-3 py-2" aria-hidden="true">
                  <div
                    className="h-2 rounded-full bg-primary/70"
                    style={{ width: `${(d.count / max) * 100}%` }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const NO_PAYMENT_STATUS = "Без статус";

/**
 * Legacy's `По начин на плащане` table (Още статистики), split per service
 * because ours tracks accommodation and transport payment separately. Every
 * status is listed, zeros included, so the rows line up with the
 * participants screen's chips.
 */
function PaymentStatsTable({ rows }: { rows: OperationalParticipantDto[] }) {
  const statuses = Object.entries(PAYMENT_STATUS_LABELS) as [
    keyof typeof PAYMENT_STATUS_LABELS,
    string,
  ][];
  const countBy = (
    service: PaymentField,
    status: keyof typeof PAYMENT_STATUS_LABELS | null,
  ) => rows.filter((r) => r.payment[service] === status).length;
  const lines = [
    ...statuses.map(([status, label]) => ({
      label,
      // One-way fares don't apply to accommodation: "—", not a misleading 0.
      accommodation: TRANSPORT_ONLY_PAYMENT_STATUSES.includes(status)
        ? null
        : countBy("accommodationStatus", status),
      transportAdvance: countBy("transportAdvanceStatus", status),
      transportOnBus: countBy("transportOnBusStatus", status),
    })),
    {
      label: NO_PAYMENT_STATUS,
      accommodation: countBy("accommodationStatus", null),
      transportAdvance: countBy("transportAdvanceStatus", null),
      transportOnBus: countBy("transportOnBusStatus", null),
    },
  ];

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="bg-muted">
          <tr>
            <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">
              Плащане
            </th>
            <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground">
              Настаняване
            </th>
            <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground">
              Транспорт (предварително)
            </th>
            <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground">
              Транспорт (в автобуса)
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.label} className="border-t border-border">
              <td className="px-3 py-2">{line.label}</td>
              <td className="px-3 py-2 text-right font-medium tabular-nums">
                {line.accommodation ?? "—"}
              </td>
              <td className="px-3 py-2 text-right font-medium tabular-nums">
                {line.transportAdvance}
              </td>
              <td className="px-3 py-2 text-right font-medium tabular-nums">
                {line.transportOnBus}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface CityStat {
  city: string;
  count: number;
}

interface SchoolStat {
  city: string;
  school: string;
  count: number;
}

const CITY_STATS_COLUMNS: ColumnDef<CityStat>[] = [
  { header: "Бройка", accessorKey: "count" },
  { header: "Град", accessorKey: "city" },
];

const SCHOOL_STATS_COLUMNS: ColumnDef<SchoolStat>[] = [
  { header: "Бройка", accessorKey: "count" },
  { header: "Град", accessorKey: "city" },
  { header: "Училище", accessorKey: "school" },
];

function SortIcon({ direction }: { direction: false | "asc" | "desc" }) {
  if (direction === "asc") return <ArrowUp aria-hidden="true" className="size-3.5" />;
  if (direction === "desc")
    return <ArrowDown aria-hidden="true" className="size-3.5" />;
  return <ArrowUpDown aria-hidden="true" className="size-3.5 opacity-50" />;
}

function matchesTableSearch(query: string, values: Array<string | number>) {
  const needle = query.trim().toLocaleLowerCase("bg");
  return (
    needle === "" ||
    values.some((value) =>
      String(value).toLocaleLowerCase("bg").includes(needle),
    )
  );
}

function TableSearch({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="mt-3 mb-3 flex items-center justify-end gap-2">
      <label className="text-sm font-medium text-muted-foreground" htmlFor={id}>
        Търсене във всички колони
      </label>
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 w-44 text-sm"
      />
    </div>
  );
}

/**
 * The `Статистика по градове` table — small and unvirtualized, so it goes
 * straight through TanStack Table's headless core with plain `<table>`
 * markup rather than through `OpsTable` (that component's CSS grid +
 * `@tanstack/react-virtual` wiring is built for the ~600-row operational
 * lists; this table never has more rows than there are distinct cities).
 * Defaults to ascending by count (legacy's order); the user can re-sort by
 * clicking either header.
 */
function CityStatsTable({ data }: { data: CityStat[] }) {
  const [sorting, setSorting] = useState<SortingState>([
    { id: "count", desc: false },
  ]);
  const [search, setSearch] = useState("");
  const filteredData = useMemo(
    () => data.filter((row) => matchesTableSearch(search, [row.count, row.city])),
    [data, search],
  );

  const table = useReactTable({
    data: filteredData,
    columns: CITY_STATS_COLUMNS,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <>
      <TableSearch id="city-statistics-search" value={search} onChange={setSearch} />
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <table className="w-full text-sm">
      <thead className="bg-muted">
        {table.getHeaderGroups().map((headerGroup) => (
          <tr key={headerGroup.id}>
            {headerGroup.headers.map((header) => {
              const canSort = header.column.getCanSort();
              const direction = header.column.getIsSorted();
              const label = flexRender(
                header.column.columnDef.header,
                header.getContext(),
              );
              return (
                <th
                  key={header.id}
                  aria-sort={
                    !canSort
                      ? undefined
                      : direction === "asc"
                        ? "ascending"
                        : direction === "desc"
                          ? "descending"
                          : "none"
                  }
                  className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground"
                >
                  {canSort ? (
                    <button
                      type="button"
                      onClick={header.column.getToggleSortingHandler()}
                      className="inline-flex w-full items-center gap-1 hover:text-foreground"
                    >
                      <span>{label}</span>
                      <SortIcon direction={direction} />
                    </button>
                  ) : (
                    label
                  )}
                </th>
              );
            })}
          </tr>
        ))}
      </thead>
      <tbody>
        {table.getRowModel().rows.map((row) => (
          <tr key={row.id} className="border-t border-border">
            {row.getVisibleCells().map((cell) => (
              <td key={cell.id} className="px-3 py-2">
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
        </table>
      </div>
    </>
  );
}

/** School equivalent of `CityStatsTable`: the data set is small enough for a
 * regular sortable table, and reuses the same visual language as locations. */
function SchoolStatsTable({ data }: { data: SchoolStat[] }) {
  const [sorting, setSorting] = useState<SortingState>([
    { id: "count", desc: false },
  ]);
  const [search, setSearch] = useState("");
  const filteredData = useMemo(
    () =>
      data.filter((row) =>
        matchesTableSearch(search, [row.count, row.city, row.school]),
      ),
    [data, search],
  );

  const table = useReactTable({
    data: filteredData,
    columns: SCHOOL_STATS_COLUMNS,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <>
      <TableSearch id="school-statistics-search" value={search} onChange={setSearch} />
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[720px] text-sm">
      <thead className="bg-muted">
        {table.getHeaderGroups().map((headerGroup) => (
          <tr key={headerGroup.id}>
            {headerGroup.headers.map((header) => {
              const canSort = header.column.getCanSort();
              const direction = header.column.getIsSorted();
              const label = flexRender(
                header.column.columnDef.header,
                header.getContext(),
              );
              return (
                <th
                  key={header.id}
                  aria-sort={
                    !canSort
                      ? undefined
                      : direction === "asc"
                        ? "ascending"
                        : direction === "desc"
                          ? "descending"
                          : "none"
                  }
                  className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground"
                >
                  {canSort ? (
                    <button
                      type="button"
                      onClick={header.column.getToggleSortingHandler()}
                      className="inline-flex w-full items-center gap-1 hover:text-foreground"
                    >
                      <SortIcon direction={direction} />
                      <span>{label}</span>
                    </button>
                  ) : (
                    label
                  )}
                </th>
              );
            })}
          </tr>
        ))}
      </thead>
      <tbody>
        {table.getRowModel().rows.map((row) => (
          <tr key={row.id} className="border-t border-border">
            {row.getVisibleCells().map((cell) => (
              <td key={cell.id} className="px-3 py-2">
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
        </table>
      </div>
    </>
  );
}

function StatCard({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-lg border border-border bg-card p-4 ${className ?? ""}`.trim()}>
      <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground">
        {title}
      </h3>
      {children}
    </div>
  );
}

const TRANSPORT_CITY: Record<OrganizedTransportationType, string> = {
  organized_sofia: "София",
  organized_plovdiv: "Пловдив",
};

/**
 * Every transport answer as one part: per organized city, each combination of
 * the answers to its extra questions („София — 10:00“), those who answered none
 * of them, then own transport and those with no transport recorded.
 */
function transportParts(
  rows: OperationalParticipantDto[],
  fullById: Map<string, EventParticipant>,
  transportGroups: TransportOptionGroupDto[],
): { label: string; value: number; unknown?: boolean }[] {
  const groups = [...transportGroups].sort((a, b) => a.sortOrder - b.sortOrder);
  const parts: { label: string; value: number; unknown?: boolean }[] = [];
  for (const type of ["organized_sofia", "organized_plovdiv"] as const) {
    const city = TRANSPORT_CITY[type];
    const cityRows = rows.filter((r) => r.registration.transportationType === type);
    const cityGroups = groups.filter((g) => g.transportationType === type);
    if (cityGroups.length === 0) {
      parts.push({ label: `От ${city}`, value: cityRows.length });
      continue;
    }
    // Every combination of the choices, in the configured order, zeros too.
    let combos: string[][] = [[]];
    for (const group of cityGroups) {
      combos = combos.flatMap((combo) => group.choices.map((choice) => [...combo, choice]));
    }
    const counts = new Map<string, number>();
    let unanswered = 0;
    for (const r of cityRows) {
      const options = fullById.get(r.registration.id)?.registration.transportationOptions;
      const answers = cityGroups.map((g) => options?.[g.id]);
      if (answers.some((a) => !a)) unanswered += 1;
      else {
        const key = answers.join(" · ");
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    for (const combo of combos) {
      const key = combo.join(" · ");
      parts.push({ label: `${city} — ${key}`, value: counts.get(key) ?? 0 });
    }
    if (unanswered > 0) {
      parts.push({ label: `${city} — без отговор`, value: unanswered });
    }
  }
  parts.push({
    label: "Собствен транспорт",
    value: rows.filter((r) => r.registration.transportationType === "personal").length,
  });
  const unrecorded = rows.filter((r) => r.registration.transportationType === null).length;
  if (unrecorded > 0) parts.push({ label: "Неуточнен", value: unrecorded, unknown: true });
  return parts;
}

/**
 * Hotels in their own colours, then own accommodation (brown) and those still
 * to be placed (red), so red wraps round next to the first hotel's blue.
 */
function accommodationParts(
  hotels: { label: string; value: number }[],
  statuses: { label: string; value: number }[],
): { label: string; value: number; color?: string }[] {
  const status = (label: string) => statuses.find((item) => item.label === label);
  const own = status(OWN_ACCOMMODATION_SECTION);
  const unplaced = status(NO_HOTEL_SECTION);
  return [
    ...hotels.map((hotel, i) => ({ ...hotel, color: HOTEL_COLORS[i] })),
    ...(own ? [{ ...own, color: OWN_ACCOMMODATION_COLOR }] : []),
    ...(unplaced ? [{ ...unplaced, color: UNPLACED_COLOR }] : []),
  ];
}

/** Shirt sizes in their order, blue shades for men's and red for women's. */
function shirtSlices(sizes: Map<TshirtSize | "unspecified", number>, hue: "blue" | "red") {
  return TSHIRT_SIZES.map((size, i) => ({
    label: TSHIRT_LABELS[size],
    value: sizes.get(size) ?? 0,
    color: rampColor(hue, i, TSHIRT_SIZES.length),
  }));
}

/**
 * A compact event-wide overview. It sits above, and does not replace, the
 * existing hotel-by-hotel cards below. That keeps the current detail intact
 * while giving operations the counts they need most often in one place. Each
 * block shows a chart by default, or its numbers.
 */
function EventSummary({
  rows,
  fullById,
  hotelGroups,
  categories,
  subcategoriesByCategory,
  transportGroups,
}: {
  rows: OperationalParticipantDto[];
  fullById: Map<string, EventParticipant>;
  hotelGroups: [string, OperationalParticipantDto[]][];
  categories: CategoryDto[];
  subcategoriesByCategory: Map<string, SubcategoryDto[]>;
  transportGroups: TransportOptionGroupDto[];
}) {
  const grades = gradeCountMap();
  const transport = new Map<TransportationType | "none", number>();
  const transportOptionCounts = new Map<string, number>();
  const shirtTotals = new Map<TshirtGender | "unspecified", number>();
  const shirtSizes = new Map<TshirtGender | "unspecified", Map<TshirtSize | "unspecified", number>>();

  for (const key of ["organized_sofia", "organized_plovdiv", "personal", "none"] as const) {
    transport.set(key, 0);
  }
  for (const key of ["male", "female", "unspecified"] as const) {
    shirtTotals.set(key, 0);
    shirtSizes.set(key, new Map());
  }

  for (const row of rows) {
    const grade = row.registration.grade;
    grades.set(grade, (grades.get(grade) ?? 0) + 1);

    const transportKey = row.registration.transportationType ?? "none";
    transport.set(transportKey, (transport.get(transportKey) ?? 0) + 1);

    const registration = fullById.get(row.registration.id)?.registration;
    for (const group of transportGroups) {
      if (group.transportationType !== row.registration.transportationType) continue;
      const answer = registration?.transportationOptions?.[group.id];
      if (answer) {
        const countKey = `${group.id}:${answer}`;
        transportOptionCounts.set(
          countKey,
          (transportOptionCounts.get(countKey) ?? 0) + 1,
        );
      }
    }
    const shirtGender = registration?.tshirtGender ?? "unspecified";
    const shirtSize = registration?.tshirtSize ?? "unspecified";
    shirtTotals.set(shirtGender, (shirtTotals.get(shirtGender) ?? 0) + 1);
    const sizes = shirtSizes.get(shirtGender)!;
    sizes.set(shirtSize, (sizes.get(shirtSize) ?? 0) + 1);
  }

  const male = rows.filter((row) => row.participant?.gender === "male").length;
  const female = rows.filter((row) => row.participant?.gender === "female").length;
  const organizedRows = rows.filter(
    (row) => row.registration.accommodationType === "organized",
  );
  const diets = dietBreakdown(organizedRows, fullById);
  const regularHotels = hotelGroups
    .filter(
      ([label]) =>
        label !== "Общо за всички хотели" &&
        label !== NO_HOTEL_SECTION &&
        label !== OWN_ACCOMMODATION_SECTION,
    )
    .sort(([a], [b]) => compareHotels(a, b))
    .map(([label, group]) => ({
      label,
      value: group.length,
    }));

  const statusAccommodationItems = [NO_HOTEL_SECTION, OWN_ACCOMMODATION_SECTION]
    .flatMap((name) => {
      const group = hotelGroups.find(([label]) => label === name);
      return group ? [{ label: name, value: group[1].length }] : [];
    });
  const gradeCounts = [...grades]
    .sort(([a], [b]) => (a ?? Infinity) - (b ?? Infinity))
    .map(([grade, value]) => ({
      label: grade === null ? "Без клас" : `${grade}. клас`,
      value,
      unknown: grade === null,
    }));

  const transportOptionItems = [...transportGroups]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .flatMap((group) =>
      group.choices.map((choice) => ({
        label: `${TRANSPORT_CITY[group.transportationType]} — ${choice}`,
        value: transportOptionCounts.get(`${group.id}:${choice}`) ?? 0,
      })),
    );
  const unrecordedTransport = transport.get("none") ?? 0;

  const maleSizes = shirtSizes.get("male")!;
  const femaleSizes = shirtSizes.get("female")!;
  const shirtTotal = (shirtTotals.get("male") ?? 0) + (shirtTotals.get("female") ?? 0);

  const tshirtRows = TSHIRT_SIZES.map((size) => {
    const male = maleSizes.get(size) ?? 0;
    const female = femaleSizes.get(size) ?? 0;
    return {
      label: TSHIRT_LABELS[size],
      total: male + female,
      male,
      female,
    };
  });

  const sortedCategories = [...categories].sort((a, b) => a.name.localeCompare(b.name, "bg"));
  const uncategorized = rows.filter((r) => !r.registration.categoryId).length;
  const categoryParts = [
    ...sortedCategories.map((category) => ({
      label: category.name,
      value: rows.filter((r) => r.registration.categoryId === category.id).length,
    })),
    ...(uncategorized > 0
      ? [{ label: "Без категория", value: uncategorized, unknown: true }]
      : []),
  ];

  const additionalLines = additionalCategoryLines(rows, categories);

  const dietItems = [
    { label: "Месо", value: diets.omnivore + diets.no_pork, color: MEAT_COLOR },
    { label: "Вегетарианско", value: diets.vegetarian, color: VEGETARIAN_COLOR },
    ...(diets.unspecified > 0
      ? [{ label: NO_DIET, value: diets.unspecified, unknown: true }]
      : []),
  ];
  const genderItems = [
    { label: "Мъже", value: male, color: "var(--series-1)" },
    { label: "Жени", value: female, color: "var(--series-8)" },
    ...(rows.length - male - female > 0
      ? [{ label: "Неуточнен", value: rows.length - male - female, unknown: true }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        <ChartDataBlock
          title="Класове"
          info="Всички участници по класа от регистрацията. „Без клас“ са тези без посочен клас, например възрастните."
          chart={<PieStat slices={colorize(gradeCounts)} />}
          data={<SummaryList items={gradeCounts} />}
        />
        <ChartDataBlock
          title="Транспорт"
          info="Всички участници. За София и Пловдив броят е по отговора на допълнителните въпроси; „без отговор“ са тези, които не са отговорили. „Собствен транспорт“ са пътуващите сами, „Неуточнен“ — без отговор за транспорта."
          chart={<PieStat donut slices={colorize(transportParts(rows, fullById, transportGroups))} />}
          data={
            <TransportSummaryList
              routeItems={[
                { label: "От София", value: transport.get("organized_sofia") ?? 0 },
                { label: "От Пловдив", value: transport.get("organized_plovdiv") ?? 0 },
                { label: "Собствен транспорт", value: transport.get("personal") ?? 0 },
                ...(unrecordedTransport > 0
                  ? [{ label: "Неуточнен", value: unrecordedTransport }]
                  : []),
              ]}
              optionItems={transportOptionItems}
            />
          }
        />
        <ChartDataBlock
          title="Настаняване"
          info="Всички участници по хотела, в който са настанени. „За настаняване“ са поискалите настаняване, които още нямат хотел; „Без настаняване“ са се погрижили сами."
          chart={<PieStat slices={colorize(accommodationParts(regularHotels, statusAccommodationItems))} />}
          data={
            <AccommodationSummaryList
              hotelItems={regularHotels}
              statusItems={statusAccommodationItems}
            />
          }
        />
        <ChartDataBlock
          title="Храна"
          info="Само участниците с настаняване от организаторите. „Без свинско“ се брои към „Месо“."
          chart={<PieStat donut slices={colorize(dietItems)} />}
          data={<SummaryList items={dietItems} />}
        />
        <ChartDataBlock
          title="Пол"
          info="Всички участници по пола в профила им."
          chart={<PieStat slices={colorize(genderItems)} />}
          data={<SummaryList items={genderItems} />}
        />
        <ChartDataBlock
          title="Тениски"
          info="Участниците, избрали мъжка или дамска тениска, по размер. Без избрана тениска не се броят."
          aside={
            <span className="text-sm font-semibold text-muted-foreground">
              Общо {shirtTotal}
            </span>
          }
          chart={
            <div className="space-y-5">
              <PieStat
                slices={colorize(tshirtRows.map((row) => ({ label: row.label, value: row.total })))}
              />
              <div className="grid gap-5 sm:grid-cols-2">
                <PieStat caption="Мъжки" donut size={180} slices={shirtSlices(maleSizes, "blue")} />
                <PieStat caption="Дамски" donut size={180} slices={shirtSlices(femaleSizes, "red")} />
              </div>
            </div>
          }
          data={<TshirtTable rows={tshirtRows} />}
        />
      </div>
      <ChartDataBlock
        title="Категории и класове"
        info="Всички участници по категорията им; в „Данни“ — и по клас."
        className="self-auto"
        aside={
          <span className="text-sm font-semibold text-muted-foreground">
            Общо {rows.length}
          </span>
        }
        chart={<PieStat legend slices={colorize(categoryParts)} />}
        data={
          <div className="overflow-x-auto rounded-r-lg border border-l-0 border-border bg-card">
            <CategoryGradeTable
              rows={rows}
              categories={categories}
              subcategoriesByCategory={subcategoriesByCategory}
            />
          </div>
        }
      />
      {additionalLines.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-lg font-bold">Допълнителни категории</h3>
          <SummaryList items={additionalLines} />
        </div>
      )}
    </div>
  );
}

function SummaryList({ items }: { items: { label: string; value: number }[] }) {
  return items.length ? (
    <dl className="divide-y divide-border/70 rounded-r-lg border border-l-0 border-border bg-card px-4">
      {items.map(({ label, value }, index) => (
        <SummaryRow key={`${label}-${index}`} label={label} value={value} />
      ))}
    </dl>
  ) : (
    <p className="text-sm text-muted-foreground">Няма данни.</p>
  );
}

function TshirtTable({
  rows,
}: {
  rows: { label: string; total: number; male: number; female: number }[];
}) {
  return (
    <div className="overflow-hidden rounded-r-lg border border-l-0 border-border bg-card">
      <table className="w-full text-sm">
        <thead className="bg-muted">
          <tr>
            <th className="px-3.5 py-2 text-left text-xs font-semibold text-muted-foreground">
              Размер
            </th>
            <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground">
              Общо
            </th>
            <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground">
              Мъжки
            </th>
            <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground">
              Дамски
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70">
          {rows.map((row) => (
            <tr key={row.label} className="transition-colors hover:bg-muted/50">
              <td className="px-3.5 py-1.5 font-medium text-muted-foreground">{row.label}</td>
              <td className="px-3 py-1.5 text-right font-bold tabular-nums">{row.total}</td>
              <td className="px-3 py-1.5 text-right font-medium tabular-nums text-muted-foreground">
                {row.male}
              </td>
              <td className="px-3 py-1.5 text-right font-medium tabular-nums text-muted-foreground">
                {row.female}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AccommodationSummaryList({
  hotelItems,
  statusItems,
}: {
  hotelItems: { label: string; value: number }[];
  statusItems: { label: string; value: number }[];
}) {
  return (
    <>
      <dl className="divide-y divide-border/70 rounded-r-lg border border-l-0 border-border bg-card px-4">
        {hotelItems.length ? (
          hotelItems.map(({ label, value }) => (
            <SummaryRow key={label} label={label} value={value} />
          ))
        ) : (
          <div className="py-2.5 text-sm text-muted-foreground">Няма разпределени хотели</div>
        )}
      </dl>
      {statusItems.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <dl className="divide-y divide-border/70 rounded-r-lg border border-l-0 border-border bg-card px-4">
            {statusItems.map(({ label, value }, index) => (
              <SummaryRow key={`${label}-${index}`} label={label} value={value} />
            ))}
          </dl>
        </div>
      )}
    </>
  );
}

/** Keeps the high-level routes visually separate from the configured choices
 * (such as arrival windows), which are only meaningful within their city. */
function TransportSummaryList({
  routeItems,
  optionItems,
}: {
  routeItems: { label: string; value: number }[];
  optionItems: { label: string; value: number }[];
}) {
  return (
    <>
      <dl className="divide-y divide-border/70 rounded-r-lg border border-l-0 border-border bg-card px-4">
        {routeItems.map(({ label, value }) => (
          <SummaryRow key={label} label={label} value={value} />
        ))}
      </dl>
      {optionItems.length > 0 && (
        <div className="mt-6 border-t border-border pt-4">
          <p className="mb-2 text-sm font-semibold text-muted-foreground">
            Часове и опции по град
          </p>
          <dl className="divide-y divide-border/70 rounded-r-lg border border-l-0 border-border bg-card px-4">
            {optionItems.map(({ label, value }, index) => (
              <SummaryRow key={`${label}-${index}`} label={label} value={value} />
            ))}
          </dl>
        </div>
      )}
    </>
  );
}

function SummaryRow({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="shrink-0 text-lg font-bold leading-none tabular-nums">{value}</dd>
    </div>
  );
}

interface TopSegment {
  type: "group" | "single";
  name?: string;
  colSpan: number;
  count: number;
  key: string;
}

function buildTopSegments(
  gradeColumns: string[],
  catSubs: SubcategoryDto[],
  catRows: OperationalParticipantDto[],
): TopSegment[] {
  const subRanges = catSubs
    .map((s) => {
      let min = s.minGrade;
      let max = s.maxGrade;
      if (min == null || max == null) {
        const m = s.name.match(/(\d+)\s*[-–]\s*(\d+)/);
        if (m) {
          min = min ?? parseInt(m[1], 10);
          max = max ?? parseInt(m[2], 10);
        }
      }
      return {
        sub: s,
        min: min ?? -Infinity,
        max: max ?? Infinity,
      };
    })
    .sort((a, b) => a.min - b.min);

  const segments: TopSegment[] = [];
  let i = 0;
  while (i < gradeColumns.length) {
    const col = gradeColumns[i];
    const gradeNum = col !== UNKNOWN_GRADE && !Number.isNaN(Number(col)) ? Number(col) : null;
    const matchingRange =
      gradeNum !== null ? subRanges.find((r) => gradeNum >= r.min && gradeNum <= r.max) : null;

    if (matchingRange) {
      let span = 1;
      while (i + span < gradeColumns.length) {
        const nextCol = gradeColumns[i + span];
        const nextNum =
          nextCol !== UNKNOWN_GRADE && !Number.isNaN(Number(nextCol)) ? Number(nextCol) : null;
        if (nextNum !== null && nextNum >= matchingRange.min && nextNum <= matchingRange.max) {
          span++;
        } else {
          break;
        }
      }

      const groupSub = matchingRange.sub;
      const count = catRows.filter(
        (r) =>
          r.registration.subcategoryId === groupSub.id ||
          (r.registration.grade !== null &&
            r.registration.grade >= matchingRange.min &&
            r.registration.grade <= matchingRange.max),
      ).length;

      segments.push({
        type: "group",
        name: groupSub.name,
        colSpan: span,
        count,
        key: `group-${groupSub.id}-${col}`,
      });
      i += span;
    } else {
      const count = catRows.filter((r) =>
        col === UNKNOWN_GRADE ? r.registration.grade === null : String(r.registration.grade) === col,
      ).length;

      segments.push({
        type: "single",
        colSpan: 1,
        count,
        key: `single-${col}`,
      });
      i++;
    }
  }

  return segments;
}

function CategoryGradeTable({
  rows,
  categories,
  subcategoriesByCategory,
}: {
  rows: OperationalParticipantDto[];
  categories: CategoryDto[];
  subcategoriesByCategory: Map<string, SubcategoryDto[]>;
}) {
  const grades = new Set<string>(STANDARD_GRADES.map(String));
  let hasUnknownGrade = false;

  for (const r of rows) {
    if (r.registration.grade !== null) {
      grades.add(String(r.registration.grade));
    } else {
      hasUnknownGrade = true;
    }
  }

  const gradeColumns = [...grades].sort((a, b) => Number(a) - Number(b));
  if (hasUnknownGrade) {
    gradeColumns.push(UNKNOWN_GRADE);
  }

  const categoryList = useMemo(() => {
    const sorted = [...categories].sort((a, b) => a.name.localeCompare(b.name, "bg"));
    const hasUncategorized = rows.some((r) => !r.registration.categoryId);
    return {
      list: sorted,
      hasUncategorized,
    };
  }, [categories, rows]);

  if (categoryList.list.length === 0 && !categoryList.hasUncategorized) {
    return <p className="p-4 text-sm text-muted-foreground">Няма категории.</p>;
  }

  const rowData = [
    ...categoryList.list.map((cat) => {
      const catRows = rows.filter((r) => r.registration.categoryId === cat.id);
      const catSubs = subcategoriesByCategory.get(cat.id) ?? [];
      const gradeCounts = new Map<string, number>();
      for (const g of gradeColumns) {
        const c = catRows.filter((r) =>
          g === UNKNOWN_GRADE ? r.registration.grade === null : String(r.registration.grade) === g,
        ).length;
        gradeCounts.set(g, c);
      }
      const topSegments = buildTopSegments(gradeColumns, catSubs, catRows);
      return {
        id: cat.id,
        name: cat.name,
        total: catRows.length,
        hasGroups: catSubs.length > 0,
        gradeCounts,
        topSegments,
      };
    }),
    ...(categoryList.hasUncategorized
      ? (() => {
          const catRows = rows.filter((r) => !r.registration.categoryId);
          const gradeCounts = new Map<string, number>();
          for (const g of gradeColumns) {
            const c = catRows.filter((r) =>
              g === UNKNOWN_GRADE ? r.registration.grade === null : String(r.registration.grade) === g,
            ).length;
            gradeCounts.set(g, c);
          }
          return [
            {
              id: "uncategorized",
              name: "Без категория",
              total: catRows.length,
              hasGroups: false,
              gradeCounts,
              topSegments: [],
            },
          ];
        })()
      : []),
  ];

  // Column totals across all categories for each grade
  const gradeTotals = new Map<string, number>();
  for (const g of gradeColumns) {
    const sum = rowData.reduce((acc, r) => acc + (r.gradeCounts.get(g) ?? 0), 0);
    gradeTotals.set(g, sum);
  }
  const grandTotal = rowData.reduce((acc, r) => acc + r.total, 0);

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-base">
        <thead className="bg-muted">
          <tr className="border-b border-border">
            <th className="border-r border-border/60 px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Категория
            </th>
            {gradeColumns.map((g) => (
              <th
                key={g}
                className="border-r border-border/60 px-3.5 py-3 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap"
              >
                {g === UNKNOWN_GRADE ? "Без клас" : `${g}. клас`}
              </th>
            ))}
            <th className="px-4 py-3 text-center text-xs font-bold text-foreground uppercase tracking-wider whitespace-nowrap">
              Общо
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {rowData.map((row, idx) => {
            const isEven = idx % 2 === 0;
            // Alternating zebra background matching the page theme
            const zebraClass = isEven
              ? "bg-muted/35 hover:bg-muted/50"
              : "bg-card hover:bg-muted/40";

            if (row.hasGroups) {
              return (
                <Fragment key={row.id}>
                  {/* Top sub-row: Grade Groups / merged cells */}
                  <tr className={`${zebraClass} transition-colors`}>
                    <td
                      rowSpan={2}
                      className="border-r border-border/70 px-4 py-2.5 text-base font-semibold text-foreground align-middle whitespace-nowrap"
                    >
                      {row.name}
                    </td>
                    {row.topSegments.map((seg) => {
                      if (seg.type === "group") {
                        return (
                          <td
                            key={seg.key}
                            colSpan={seg.colSpan}
                            className={`border-x-2 border-foreground/35 border-b-0 px-3.5 py-2 text-center font-bold text-base text-foreground tabular-nums ${
                              isEven ? "bg-muted/70" : "bg-muted/40"
                            }`}
                            title={`Група ${seg.name}: ${seg.count}`}
                          >
                            {seg.count}
                          </td>
                        );
                      }
                      return (
                        <td
                          key={seg.key}
                          className="border-r border-b-0 px-3.5 py-2 text-center text-base text-muted-foreground/50 tabular-nums"
                        >
                          {seg.count}
                        </td>
                      );
                    })}
                    <td
                      rowSpan={2}
                      className="border-l border-border/70 px-4 py-2.5 text-center text-base font-bold text-foreground align-middle tabular-nums"
                    >
                      {row.total}
                    </td>
                  </tr>

                  {/* Bottom sub-row: Individual class counts */}
                  <tr className={`${zebraClass} transition-colors`}>
                    {gradeColumns.map((g) => {
                      const count = row.gradeCounts.get(g) ?? 0;
                      return (
                        <td
                          key={g}
                          className={`border-r border-border/40 px-3.5 py-2 text-center text-base tabular-nums ${
                            count > 0 ? "font-semibold text-foreground" : "text-muted-foreground/60"
                          }`}
                        >
                          {count}
                        </td>
                      );
                    })}
                  </tr>
                </Fragment>
              );
            }

            // Categories without groups (single row)
            return (
              <tr key={row.id} className={`${zebraClass} transition-colors`}>
                <td className="border-r border-border/70 px-4 py-2.5 text-base font-semibold text-foreground whitespace-nowrap">
                  {row.name}
                </td>
                {gradeColumns.map((g) => {
                  const count = row.gradeCounts.get(g) ?? 0;
                  return (
                    <td
                      key={g}
                      className={`border-r border-border/40 px-3.5 py-2.5 text-center text-base tabular-nums ${
                        count > 0 ? "font-semibold text-foreground" : "text-muted-foreground/60"
                      }`}
                    >
                      {count}
                    </td>
                  );
                })}
                <td className="border-l border-border/70 px-4 py-2.5 text-center text-base font-bold text-foreground tabular-nums">
                  {row.total}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="border-t-2 border-border bg-muted/60 font-semibold">
          <tr>
            <td className="border-r border-border/70 px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Общо
            </td>
            {gradeColumns.map((g) => (
              <td
                key={g}
                className="border-r border-border/40 px-3.5 py-3 text-center text-base font-bold tabular-nums text-foreground"
              >
                {gradeTotals.get(g) ?? 0}
              </td>
            ))}
            <td className="border-l border-border/70 px-4 py-3 text-center text-lg font-black tabular-nums text-foreground">
              {grandTotal}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

/**
 * One `По размери` line: total plus the per-gender split legacy shows inline
 * (`XS: 21 (М: 2, Ж: 19)`), extended with an explicit `Неуточнен` figure so
 * the three parenthesized numbers always sum to the leading total — even
 * when every row's gender is unspecified (see `tshirtBreakdown`'s comment).
 */
function SizeRow({ label, bucket }: { label: string; bucket: SizeBucket }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">
        {bucket.total}{" "}
        <span className="font-normal text-muted-foreground">
          (М: {bucket.male}, Ж: {bucket.female})
        </span>
      </dd>
    </div>
  );
}
