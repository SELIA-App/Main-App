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
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type { EventParticipant } from "@/core/entities";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { TSHIRT_SIZES, type Diet, type TshirtSize } from "@/core/entities/registration";
import {
  DIET_LABELS,
  GENDER_LABELS,
  TSHIRT_LABELS,
} from "@/ui/components/accommodation/labels";
import { canManageRegistrations } from "@/ui/components/accommodation/scopes";
import { PageTitle, SectionLabel } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";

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
 * The registration timeline is still genuinely not exposed by this API
 * (spec §7) and stays omitted.
 *
 * The joined data needs `manage:registrations` (`canManageRegistrations`);
 * every operational role holds it today, but `По размери`/`По тип храна`
 * degrade to an all-"Без размер"/all-"Неуточнена" reading rather than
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
export function StatisticsPage() {
  const { eventId } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const categories = useCategories(eventId);
  const me = useMe();
  const mayManage = canManageRegistrations(me.data);
  const participants = useEventParticipants(eventId, mayManage);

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

  // Gate on categories and the joined registrations too, not just the
  // accommodation view (matches RegistryPage's/AllDataPage's convention):
  // otherwise the category × grade matrix (and, now, По размери/По тип
  // храна) would briefly render with every value falling back to its
  // unknown bucket and flip to real data once the slower query settles.
  if (view.isLoading || categories.isLoading || participants.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <div className="space-y-8">
      <PageTitle>Статистики</PageTitle>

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
          const k = r.bus?.name ?? "Без автобус";
          buses.set(k, (buses.get(k) ?? 0) + 1);
        }

        const sizes = tshirtBreakdown(rows, fullById);
        const diets = dietBreakdown(rows, fullById);

        return (
          <section key={name}>
            <SectionLabel>{name}</SectionLabel>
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

              <StatCard title="По тип храна">
                <dl className="space-y-1 text-sm">
                  <Row label={DIET_LABELS.omnivore} value={diets.omnivore} />
                  <Row label={DIET_LABELS.no_pork} value={diets.no_pork} />
                  <Row label={DIET_LABELS.vegetarian} value={diets.vegetarian} />
                  <Row label={NO_DIET} value={diets.unspecified} />
                </dl>
              </StatCard>

              <StatCard title="Автобуси">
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
        <SectionLabel>Статистика по градове</SectionLabel>
        <div className="mt-3 overflow-hidden rounded-lg border border-border bg-card">
          <CityStatsTable data={cities} />
        </div>
      </section>
    </div>
  );
}

interface CityStat {
  city: string;
  count: number;
}

const CITY_STATS_COLUMNS: ColumnDef<CityStat>[] = [
  { header: "Град", accessorKey: "city" },
  { header: "Брой участници", accessorKey: "count" },
];

function SortIcon({ direction }: { direction: false | "asc" | "desc" }) {
  if (direction === "asc") return <ArrowUp aria-hidden="true" className="size-3.5" />;
  if (direction === "desc")
    return <ArrowDown aria-hidden="true" className="size-3.5" />;
  return <ArrowUpDown aria-hidden="true" className="size-3.5 opacity-50" />;
}

/**
 * The `Статистика по градове` table — small and unvirtualized, so it goes
 * straight through TanStack Table's headless core with plain `<table>`
 * markup rather than through `OpsTable` (that component's CSS grid +
 * `@tanstack/react-virtual` wiring is built for the ~600-row operational
 * lists; this table never has more rows than there are distinct cities).
 * Defaults to descending by count (legacy's order); the user can re-sort by
 * clicking either header.
 */
function CityStatsTable({ data }: { data: CityStat[] }) {
  const [sorting, setSorting] = useState<SortingState>([
    { id: "count", desc: true },
  ]);

  const table = useReactTable({
    data,
    columns: CITY_STATS_COLUMNS,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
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
                      className="inline-flex items-center gap-1 hover:text-foreground"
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
  const grades = new Set<string>();

  for (const r of rows) {
    const category = r.registration.categoryId
      ? categoryName.get(r.registration.categoryId) ?? "—"
      : "—";
    const grade =
      r.registration.grade !== null ? String(r.registration.grade) : UNKNOWN_GRADE;
    grades.add(grade);
    const byGrade = counts.get(category) ?? new Map<string, number>();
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
                    {byGrade.get(g) ?? ""}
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
