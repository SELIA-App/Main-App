import { useMemo } from "react";
import type { ReactNode } from "react";
import { useOperationalParticipants } from "@/application/accommodation";
import { useCategories } from "@/application/events";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { PageTitle, SectionLabel } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";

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
      const c = r.school?.settlement;
      if (c) map.set(c, (map.get(c) ?? 0) + 1);
    }
    return [...map].sort((a, b) => b[1] - a[1]);
  }, [all]);

  if (view.isLoading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-8">
      <PageTitle>Статистики</PageTitle>

      {hotelGroups.map(([name, rows]) => {
        // OIDC's `gender` claim (as Logto passes it through) uses "male" /
        // "female" — confirmed against `GET /accommodation/.../participants`
        // in the browser (see task-10-report.md). Anything else (including
        // null, which is what the local seed's Logto-less synthetic subjects
        // resolve to) falls into "Неуточнен".
        const male = rows.filter((r) => r.participant?.gender === "male").length;
        const female = rows.filter((r) => r.participant?.gender === "female").length;

        const buses = new Map<string, number>();
        for (const r of rows) {
          const k = r.bus?.name ?? "Без автобус";
          buses.set(k, (buses.get(k) ?? 0) + 1);
        }

        const byCategory = new Map<string, number>();
        for (const r of rows) {
          const k = r.registration.categoryId
            ? categoryName.get(r.registration.categoryId) ?? "—"
            : "—";
          byCategory.set(k, (byCategory.get(k) ?? 0) + 1);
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
                  <Row label="Мъж" value={male} />
                  <Row label="Жена" value={female} />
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

              <StatCard title="Категории">
                <dl className="space-y-1 text-sm">
                  {[...byCategory]
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => (
                      <Row key={k} label={k} value={v} />
                    ))}
                </dl>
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

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
