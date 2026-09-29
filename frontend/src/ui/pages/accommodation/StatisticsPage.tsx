import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useOperationalParticipants } from "@/application/accommodation";
import { useCategories } from "@/application/events";
import { useMe } from "@/application/me";
import { useEventParticipants } from "@/application/registrations";
import { useTransportOptions } from "@/application/transportOptions";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type { EventParticipant, TransportOptionGroupDto } from "@/core/entities";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import {
  TSHIRT_SIZES,
  type Diet,
  type TshirtGender,
  type TshirtSize,
} from "@/core/entities/registration";
import {
  GENDER_LABELS,
  TSHIRT_LABELS,
} from "@/ui/components/accommodation/labels";
import { canManageRegistrations } from "@/ui/components/accommodation/scopes";
import { formatSofiaDate, sofiaDayKey } from "@/lib/datetime";
import { PageTitle, SectionLabel } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { Input } from "@/ui/components/ui/input";

/** Explicit unknown buckets, matching the page's existing convention (`Без
 * автобус`, city's `Неуточнен`) rather than silently dropping a row. */
const NO_SIZE = "Без размер";
const NO_DIET = "Неуточнена";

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
 * The joined data needs `manage:registrations` (`canManageRegistrations`),
 * which only the Organizer / Admin role holds, so for the hotel/bus/arrivals
 * desks `По размери`/`По тип храна` degrade to an all-"Без размер"/all-"Неуточнена" reading rather than
 * breaking if a principal ever lacks it (same "—"-on-missing-data contract
 * as the rest of this module).
 *
 * The per-hotel breakdown (`hotelGroups` below) splits the `hotel === null`
 * bucket in two rather than lumping it under one "Без настаняване" label —
 * `registration.accommodationType === "organized"` with no hotel means the
 * group hasn't been placed yet (the operator needs to see this); anything
 * else means they never wanted organized accommodation. See `hotelGroups`'s
 * own comment.
 */
export function StatisticsPage({ eventId: propEventId }: { eventId?: string } = {}) {
  const operational = useOperationalEvent();
  const eventId = propEventId ?? operational.eventId;
  const view = useOperationalParticipants(eventId);
  const categories = useCategories(eventId);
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
      // `hotel === null` conflates two different situations (spec §4.2 /
      // §4.7): someone who wants no organized accommodation, versus someone
      // whose group simply hasn't been placed in a room yet.
      // `registration.accommodationType` is the only field that tells them
      // apart — `"organized"` with no hotel means unplaced and needs the
      // operator's attention; anything else means they never needed one.
      const key =
        r.hotel?.name ??
        (r.registration.accommodationType === "organized"
          ? "Не са настанени (чакат стая)"
          : "Без настаняване (собствено)");
      const list = map.get(key) ?? [];
      list.push(r);
      map.set(key, list);
    }
    return [...map];
  }, [all]);

  const categoryName = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories.data ?? []) map.set(c.id, c.name);
    return map;
  }, [categories.data]);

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

  // Gate on categories and the joined registrations too, not just the
  // accommodation view (matches RegistryPage's/AllDataPage's convention):
  // otherwise the category × grade matrix (and, now, По размери/По тип
  // храна) would briefly render with every value falling back to its
  // unknown bucket and flip to real data once the slower query settles.
  if (
    !eventId ||
    view.isLoading ||
    categories.isLoading ||
    participants.isLoading ||
    transportOptions.isLoading
  ) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <div className="space-y-8">
      <PageTitle>Статистики</PageTitle>

      <EventSummary
        rows={all}
        fullById={fullById}
        hotelGroups={hotelGroups}
        categoryName={categoryName}
        transportGroups={transportOptions.data ?? []}
      />

      {hotelGroups.map(([name, rows]) => {
        // `participant.gender` is the OIDC `gender` claim, passed through by
        // Logto unmodified — NOT verified against local data (Task 11 finding
        // #4/#6): every row in the local seed has `participant: null` (no
        // Logto directory lookup ran), so "male"/"female" have never actually
        // been observed here, only assumed from the OIDC convention. Anything
        // else (including the null every seeded row resolves to) falls into
        // "Неуточнен".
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
          <section key={name}>
            <SectionLabel className="normal-case text-2xl font-extrabold tracking-tight sm:text-3xl">
              {name}
            </SectionLabel>
            <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <StatCard title="Общо">
                <p className="text-3xl font-semibold">{rows.length}</p>
              </StatCard>

              <StatCard title="По пол">
                <dl className="space-y-1 text-sm">
                  <Row label={GENDER_LABELS.male} value={male} />
                  <Row label={GENDER_LABELS.female} value={female} />
                  <Row label="Неуточнен" value={rows.length - male - female} />
                </dl>
              </StatCard>

              <StatCard title="По размери">
                <dl className="space-y-1 text-sm">
                  {TSHIRT_SIZES.map((size) => (
                    <SizeRow key={size} label={TSHIRT_LABELS[size]} bucket={sizes[size]} />
                  ))}
                  <SizeRow label={NO_SIZE} bucket={sizes.unspecified} />
                </dl>
              </StatCard>

              <StatCard title="Храна">
                <dl className="space-y-1 text-sm">
                  <Row label="Месо" value={diets.omnivore + diets.no_pork} />
                  <Row label="Вегетарианско" value={diets.vegetarian} />
                  <Row label={NO_DIET} value={diets.unspecified} />
                </dl>
              </StatCard>

              <StatCard title="Разпределение по автобус">
                <dl className="space-y-1 text-sm">
                  {[...buses].map(([k, v]) => (
                    <Row key={k} label={k} value={v} />
                  ))}
                </dl>
              </StatCard>

              <StatCard title="Категории и класове">
                <CategoryGradeMatrix rows={rows} categoryName={categoryName} />
              </StatCard>
            </div>
          </section>
        );
      })}

      <section>
        <SectionLabel className="inline-flex items-baseline gap-2 normal-case text-2xl font-extrabold tracking-tight sm:text-3xl">
          <span>Населени места</span>
          <span className="tabular-nums">{cities.length}</span>
        </SectionLabel>
        <CityStatsTable data={cities} />
      </section>

      <section>
        <SectionLabel className="inline-flex items-baseline gap-2 normal-case text-2xl font-extrabold tracking-tight sm:text-3xl">
          <span>Училища</span>
          <span className="tabular-nums">{schools.length}</span>
        </SectionLabel>
        <SchoolStatsTable data={schools} />
      </section>

      <section>
        <SectionLabel className="inline-flex items-baseline gap-2 normal-case text-2xl font-extrabold tracking-tight sm:text-3xl">
          <span>Регистрации по дни</span>
          <span className="tabular-nums">{timeline.length}</span>
        </SectionLabel>
        <RegistrationTimeline data={timeline} />
      </section>
    </div>
  );
}

/**
 * Registrations per calendar day. A plain table with an inline CSS bar —
 * this page draws no charts and takes no charting dependency.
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

function StatCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground">
        {title}
      </h3>
      {children}
    </div>
  );
}

/**
 * A compact event-wide overview. It sits above, and does not replace, the
 * existing hotel-by-hotel cards below. That keeps the current detail intact
 * while giving operations the counts they need most often in one place.
 */
function EventSummary({
  rows,
  fullById,
  hotelGroups,
  categoryName,
  transportGroups,
}: {
  rows: OperationalParticipantDto[];
  fullById: Map<string, EventParticipant>;
  hotelGroups: [string, OperationalParticipantDto[]][];
  categoryName: Map<string, string>;
  transportGroups: TransportOptionGroupDto[];
}) {
  const grades = gradeCountMap();
  const transport = new Map<"sofia" | "plovdiv" | "none", number>();
  const transportOptionCounts = new Map<string, number>();
  const shirtTotals = new Map<TshirtGender | "unspecified", number>();
  const shirtSizes = new Map<TshirtGender | "unspecified", Map<TshirtSize | "unspecified", number>>();

  for (const key of ["sofia", "plovdiv", "none"] as const) transport.set(key, 0);
  for (const key of ["female", "male", "unspecified"] as const) {
    shirtTotals.set(key, 0);
    shirtSizes.set(key, new Map());
  }

  for (const row of rows) {
    const grade = row.registration.grade;
    grades.set(grade, (grades.get(grade) ?? 0) + 1);

    const transportKey =
      row.registration.transportationType === "organized_sofia"
        ? "sofia"
        : row.registration.transportationType === "organized_plovdiv"
          ? "plovdiv"
          : "none";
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

  const female = rows.filter((row) => row.participant?.gender === "female").length;
  const male = rows.filter((row) => row.participant?.gender === "male").length;
  const diets = dietBreakdown(rows, fullById);
  const hotelCounts = hotelGroups.slice(1).map(([label, group]) => ({
    label,
    value: group.length,
  }));
  const gradeCounts = [...grades]
    .sort(([a], [b]) => (a ?? Infinity) - (b ?? Infinity))
    .map(([grade, value]) => ({
      label: grade === null ? "Без клас" : `${grade}. клас`,
      value,
    }));
  const categoryCounts = new Map<
    string,
    { name: string; total: number; grades: Map<number | null, number> }
  >();
  for (const [id, name] of categoryName) {
    categoryCounts.set(id, { name, total: 0, grades: gradeCountMap() });
  }
  for (const row of rows) {
    const id = row.registration.categoryId ?? "uncategorized";
    const category =
      categoryCounts.get(id) ??
      { name: "Без категория", total: 0, grades: gradeCountMap() };
    category.total += 1;
    const grade = row.registration.grade;
    category.grades.set(grade, (category.grades.get(grade) ?? 0) + 1);
    categoryCounts.set(id, category);
  }
  const categoryStats = [...categoryCounts.values()]
    .sort((a, b) => a.name.localeCompare(b.name, "bg"))
    .map((category) => ({
      ...category,
      gradeItems: [...category.grades]
        .sort(([a], [b]) => (a ?? Infinity) - (b ?? Infinity))
        .map(([grade, value]) => ({
          label: grade === null ? "Без клас" : `${grade}. клас`,
          value,
        })),
    }));
  const transportOptionItems = [...transportGroups]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .flatMap((group) =>
      group.choices.map((choice) => ({
        label: `${group.transportationType === "organized_sofia" ? "София" : "Пловдив"} — ${choice}`,
        value: transportOptionCounts.get(`${group.id}:${choice}`) ?? 0,
      })),
    );

  const femaleSizes = shirtSizes.get("female")!;
  const maleSizes = shirtSizes.get("male")!;
  const unspecifiedSizes = shirtSizes.get("unspecified")!;

  const tshirtRows = [
    ...TSHIRT_SIZES.map((size) => {
      const female = femaleSizes.get(size) ?? 0;
      const male = maleSizes.get(size) ?? 0;
      const unspecified = unspecifiedSizes.get(size) ?? 0;
      return {
        label: TSHIRT_LABELS[size],
        total: female + male + unspecified,
        female,
        male,
      };
    }),
    {
      label: NO_SIZE,
      total:
        (femaleSizes.get("unspecified") ?? 0) +
        (maleSizes.get("unspecified") ?? 0) +
        (unspecifiedSizes.get("unspecified") ?? 0),
      female: femaleSizes.get("unspecified") ?? 0,
      male: maleSizes.get("unspecified") ?? 0,
    },
  ];

  return (
    <section className="space-y-6 border-y border-border pb-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <SectionLabel>Обобщение за събитието</SectionLabel>
          <p className="mt-1 text-sm text-muted-foreground">
            Най-важните оперативни данни на едно място
          </p>
        </div>
        <div className="mt-3 rounded-xl border border-primary/30 bg-primary/10 px-5 py-4 text-right shadow-sm">
          <div className="text-xs font-bold uppercase tracking-[0.08em] text-primary">Общо участници</div>
          <div className="mt-1 text-5xl font-black leading-none text-primary tabular-nums sm:text-6xl">{rows.length}</div>
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        <SummaryCard title="Класове" items={gradeCounts} />
        <TransportSummaryCard
          routeItems={[
            { label: "От София", value: transport.get("sofia") ?? 0 },
            { label: "От Пловдив", value: transport.get("plovdiv") ?? 0 },
            { label: "Без транспорт", value: transport.get("none") ?? 0 },
          ]}
          optionItems={transportOptionItems}
        />
        <SummaryCard title="Настаняване" items={hotelCounts} />
        <SummaryCard
          title="Храна"
          items={[
            { label: "Месо", value: diets.omnivore + diets.no_pork },
            { label: "Вегетарианско", value: diets.vegetarian },
            { label: NO_DIET, value: diets.unspecified },
          ]}
        />
        <SummaryCard
          title="Пол"
          items={[
            { label: "Жени", value: female },
            { label: "Мъже", value: male },
            { label: "Неуточнен", value: rows.length - female - male },
          ]}
        />
        <div className="self-start border-l-2 border-primary/70 pl-4">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Тениски</h3>
            <span className="text-sm font-semibold text-muted-foreground">
              Общо {(shirtTotals.get("female") ?? 0) + (shirtTotals.get("male") ?? 0) + (shirtTotals.get("unspecified") ?? 0)}
            </span>
          </div>
          <div className="mt-2 overflow-hidden rounded-r-lg border border-l-0 border-border bg-card">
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
                    Дамски
                  </th>
                  <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground">
                    Мъжки
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {tshirtRows.map((row) => (
                  <tr key={row.label} className="transition-colors hover:bg-muted/50">
                    <td className="px-3.5 py-1.5 font-medium text-muted-foreground">
                      {row.label}
                    </td>
                    <td className="px-3 py-1.5 text-right font-bold tabular-nums">
                      {row.total}
                    </td>
                    <td className="px-3 py-1.5 text-right font-medium tabular-nums text-muted-foreground">
                      {row.female}
                    </td>
                    <td className="px-3 py-1.5 text-right font-medium tabular-nums text-muted-foreground">
                      {row.male}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(shirtTotals.get("unspecified") ?? 0) > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Без избран вид тениска: {shirtTotals.get("unspecified")}
            </p>
          )}
        </div>
      </div>
      <CategorySummary categories={categoryStats} />
    </section>
  );
}

function SummaryCard({
  title,
  items,
}: {
  title: string;
  items: { label: string; value: number }[];
}) {
  return (
    <div className="self-start border-l-2 border-primary/70 pl-4">
      <h3 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h3>
      {items.length ? (
        <dl className="mt-2 divide-y divide-border/70 rounded-r-lg border border-l-0 border-border bg-card px-4">
          {items.map(({ label, value }, index) => (
            <SummaryRow key={`${label}-${index}`} label={label} value={value} />
          ))}
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">Няма данни.</p>
      )}
    </div>
  );
}

/** Keeps the high-level routes visually separate from the configured choices
 * (such as arrival windows), which are only meaningful within their city. */
function TransportSummaryCard({
  routeItems,
  optionItems,
}: {
  routeItems: { label: string; value: number }[];
  optionItems: { label: string; value: number }[];
}) {
  return (
    <div className="self-start border-l-2 border-primary/70 pl-4">
      <h3 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Транспорт</h3>
      <dl className="mt-2 divide-y divide-border/70 rounded-r-lg border border-l-0 border-border bg-card px-4">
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
    </div>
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

function CategorySummary({
  categories,
}: {
  categories: Array<{
    name: string;
    total: number;
    gradeItems: { label: string; value: number }[];
  }>;
}) {
  return (
    <div className="border-l-2 border-primary/70 pl-4">
      <h3 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Категории</h3>
      {categories.length ? (
        <div className="mt-2 grid gap-5 sm:grid-cols-2 2xl:grid-cols-3">
          {categories.map((category) => (
            <div key={category.name} className="rounded-r-lg border border-l-0 border-border bg-card px-4">
              <div className="flex items-baseline justify-between gap-3 py-3">
                <h4 className="font-semibold">{category.name}</h4>
                <span className="text-lg font-bold leading-none tabular-nums">
                  {category.total}
                </span>
              </div>
              {category.gradeItems.length ? (
                <dl className="divide-y divide-border/70 border-t border-border">
                  {category.gradeItems.map(({ label, value }) => (
                    <SummaryRow key={label} label={label} value={value} />
                  ))}
                </dl>
              ) : (
                <p className="border-t border-border py-3 text-sm text-muted-foreground">
                  Няма участници.
                </p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Няма категории.</p>
      )}
    </div>
  );
}

/**
 * `Категории и класове` — a category × grade matrix (spec §4.8), replacing
 * what used to be a flat per-category count. `registration.grade` (a numeric
 * grade level, or `null`) is the column axis; category name (joined from
 * `useCategories`, same as the rest of this page) is the row axis. Both axes
 * get an explicit unknown bucket (`—`) rather than dropping rows with no
 * category or no grade — consistent with this page's other tables (`Без
 * автобус`, city's `Неуточнен`).
 */
function CategoryGradeMatrix({
  rows,
  categoryName,
}: {
  rows: OperationalParticipantDto[];
  categoryName: Map<string, string>;
}) {
  const counts = new Map<string, Map<string, number>>();
  const grades = new Set<string>(STANDARD_GRADES.map(String));

  for (const name of categoryName.values()) {
    counts.set(name, new Map(STANDARD_GRADES.map((grade) => [String(grade), 0])));
  }

  for (const r of rows) {
    const category = r.registration.categoryId
      ? categoryName.get(r.registration.categoryId) ?? "—"
      : "—";
    const grade =
      r.registration.grade !== null ? String(r.registration.grade) : UNKNOWN_GRADE;
    grades.add(grade);
    const byGrade =
      counts.get(category) ??
      new Map(STANDARD_GRADES.map((knownGrade) => [String(knownGrade), 0]));
    byGrade.set(grade, (byGrade.get(grade) ?? 0) + 1);
    counts.set(category, byGrade);
  }

  const categories = [...counts.keys()].sort((a, b) => a.localeCompare(b, "bg"));
  const gradeColumns = [...grades].sort((a, b) => {
    if (a === UNKNOWN_GRADE) return 1;
    if (b === UNKNOWN_GRADE) return -1;
    return Number(a) - Number(b);
  });

  if (categories.length === 0) {
    return <p className="text-sm text-muted-foreground">Няма данни.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="text-sm">
        <thead>
          <tr>
            <th className="pr-3 text-left text-xs font-semibold text-muted-foreground">
              Категория
            </th>
            {gradeColumns.map((g) => (
              <th
                key={g}
                className="px-2 text-right text-xs font-semibold text-muted-foreground"
              >
                {g === UNKNOWN_GRADE ? g : `${g} клас`}
              </th>
            ))}
            <th className="pl-2 text-right text-xs font-semibold text-muted-foreground">
              Общо
            </th>
          </tr>
        </thead>
        <tbody>
          {categories.map((category) => {
            const byGrade = counts.get(category) ?? new Map<string, number>();
            const total = [...byGrade.values()].reduce((a, b) => a + b, 0);
            return (
              <tr key={category} className="border-t border-border">
                <td className="whitespace-nowrap pr-3 py-1">{category}</td>
                {gradeColumns.map((g) => (
                  <td key={g} className="px-2 py-1 text-right text-muted-foreground">
                    {byGrade.get(g) ?? 0}
                  </td>
                ))}
                <td className="pl-2 py-1 text-right font-medium">{total}</td>
              </tr>
            );
          })}
        </tbody>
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
          (М: {bucket.male}, Ж: {bucket.female}, Неуточнен: {bucket.unspecified})
        </span>
      </dd>
    </div>
  );
}
