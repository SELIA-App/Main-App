import { useMemo } from "react";
import type { ReactNode } from "react";
import { useOperationalParticipants } from "@/application/accommodation";
import { useCategories } from "@/application/events";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { GENDER_LABELS } from "@/ui/components/accommodation/labels";
import { PageTitle, SectionLabel } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";

/** Unspecified-settlement bucket, matching the sibling cards' convention of
 * an explicit unknown bucket (`Без автобус`, `Неуточнен`) rather than
 * silently dropping the row. */
const UNKNOWN_CITY = "Неуточнен";
/** Column label for a row with no numeric `registration.grade`. */
const UNKNOWN_GRADE = "—";

/**
 * `Статистики` — partial by design.
 *
 * Legacy also shows t-shirt-size and diet breakdowns and a registration
 * timeline; none of those fields are exposed by this API (spec §7 gaps 5–6),
 * so those sections are omitted rather than faked. Only the sections that
 * resolve from the shared `useOperationalParticipants` projection are built:
 * Общо, По пол, Автобуси, Категории, and the city table.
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

  const cities = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of all) {
      const c = r.school?.settlement ?? UNKNOWN_CITY;
      map.set(c, (map.get(c) ?? 0) + 1);
    }
    return [...map].sort((a, b) => b[1] - a[1]);
  }, [all]);

  // Gate on categories too, not just the participants view (matches
  // RegistryPage's/AllDataPage's convention): otherwise the category × grade
  // matrix below would briefly render with every category as its raw id
  // (falling back to "—") and flip to real names once this query settles.
  if (view.isLoading || categories.isLoading) {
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
          <table className="w-full text-sm">
            <thead className="bg-muted">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">
                  Град
                </th>
                <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">
                  Брой участници
                </th>
              </tr>
            </thead>
            <tbody>
              {cities.map(([city, count]) => (
                <tr key={city} className="border-t border-border">
                  <td className="px-3 py-2">{city}</td>
                  <td className="px-3 py-2">{count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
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
