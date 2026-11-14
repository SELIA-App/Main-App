import { useMemo, useState } from "react";
import { ListOrdered, Shuffle } from "lucide-react";
import { useQueries } from "@tanstack/react-query";
import { useCategories } from "@/application/events";
import { qk } from "@/application/queryKeys";
import { canWatchAllScoring, useMe } from "@/application/me";
import { useParticipantRows } from "@/application/registrations";
import {
  useCategoryResults,
  useSubcategoryResults,
} from "@/application/scoringResults";
import { GUARDIAN_TYPE_LABELS, type ParticipantRowDto } from "@/core/entities";
import { gateways } from "@/services/container";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Button } from "@/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Separator } from "@/ui/components/ui/separator";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
import { WarningHint } from "@/ui/components/scoring/WarningHint";
import {
  awardees,
  awardeeTies,
  inAwardOrder,
  shuffledAwardees,
  uniqueGuardians,
  type Awardee,
  type AwardGuardian,
} from "@/ui/lib/awards";
import { awaitingFixGroups } from "@/ui/lib/rankingRows";
import { TIE_COLORS } from "@/ui/lib/scoringBoard";

/** What is read out on stage for one participant. */
interface Person {
  name: string;
  grade: number | null;
  school: string;
  city: string;
  /** Who accompanies them; read out only for the first place. */
  guardian: AwardGuardian | null;
}

function personOf(row: ParticipantRowDto): Person {
  const { basics } = row;
  return {
    name: basics.shortName || String(basics.code),
    grade: basics.grade,
    school: basics.school?.name ?? "",
    city: basics.settlement ?? basics.school?.settlement ?? "",
    guardian: row.awards?.guardian ?? null,
  };
}

/**
 * One choice in the dropdown: a category with age groups is awarded one group
 * at a time (each has its own ranking, there is no list for the whole
 * category); a group category, or one without age groups, as a whole.
 */
interface AwardScope {
  value: string;
  label: string;
  title: string;
  categoryId?: string;
  subcategoryId?: string;
}

/**
 * The awards on the last day, built for a phone: one dropdown of categories
 * (main ones, then the additional ones) with their age groups, the Top-N or
 * the first 10 places, with place, name, grade, school and city. A group is one
 * awardee with its members listed under its name. „Разбъркай“ keeps the places
 * and lists the same awardees in a random order, for calling them up on stage;
 * „Подреди“ then puts them back in order.
 */
export function AwardsPage() {
  const me = useMe();
  const { eventId } = useScopedEvent();
  const categories = useCategories(eventId || undefined);
  const participants = useParticipantRows(eventId || undefined);
  const [scopeValue, setScopeValue] = useState<string>();
  // Null: by place. Otherwise the seed of the current random order.
  const [seed, setSeed] = useState<number | null>(null);

  const people = useMemo(
    () =>
      new Map(
        (participants.data?.participants ?? []).map((p) => [p.id, personOf(p)]),
      ),
    [participants.data],
  );
  // Main categories first, the additional ones after.
  const scored = inAwardOrder(
    (categories.data ?? []).filter((c) => c.criteria?.length),
  );
  const divided = scored.filter((c) => c.isGroup !== true);
  const subcategoryQueries = useQueries({
    queries: divided.map((c) => ({
      queryKey: qk.subcategories(c.id),
      queryFn: () => gateways.categories.listSubcategories(c.id),
    })),
  });
  const subcategoriesOf = new Map(
    divided.map((c, i) => [c.id, subcategoryQueries[i]?.data ?? []]),
  );
  const scopes = scored.flatMap((c): AwardScope[] => {
    const name = c.additionalOnly ? `${c.name} · допълнителна` : c.name;
    const divisions = subcategoriesOf.get(c.id) ?? [];
    return divisions.length === 0
      ? [{ value: c.id, label: name, title: c.name, categoryId: c.id }]
      : divisions.map((s) => ({
          value: s.id,
          label: `${name} · ${s.name}`,
          title: `${c.name} · ${s.name}`,
          subcategoryId: s.id,
        }));
  });
  const selected = scopes.find((s) => s.value === scopeValue) ?? scopes[0];

  if (!me.isLoading && !canWatchAllScoring(me.data)) {
    return (
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Нямате достъп</CardTitle>
          <CardDescription>
            Награждаването изисква право scoring:admin или scoring:coordinator.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Оценяване"
        title="Награждаване"
        description="Отличените по категории, за обявяване на местата."
        // Beside the title rather than among the actions, so a phone keeps
        // it on the title's line. Once shuffled, it becomes „Подреди“.
        badge={
          <Button
            className="ml-auto"
            variant="outline"
            onClick={() =>
              setSeed(seed === null ? Math.floor(Math.random() * 2 ** 32) : null)
            }
          >
            {seed === null ? (
              <>
                <Shuffle /> Разбъркай
              </>
            ) : (
              <>
                <ListOrdered /> Подреди
              </>
            )}
          </Button>
        }
      />

      {categories.isLoading ||
      participants.isLoading ||
      subcategoryQueries.some((q) => q.isLoading) ? (
        <Skeleton className="h-64 w-full" />
      ) : !selected ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Няма категории с критерии за оценяване.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {/* A dropdown rather than tabs: many categories wrap into rows on a phone. */}
          <Select value={selected.value} onValueChange={setScopeValue}>
            <SelectTrigger
              className="w-full bg-card sm:w-96"
              aria-label="Категория и възрастова група"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {scopes.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ScopeAwards
            key={selected.value}
            eventId={eventId}
            categoryId={selected.categoryId}
            subcategoryId={selected.subcategoryId}
            title={selected.title}
            people={people}
            seed={seed}
          />
        </div>
      )}
    </div>
  );
}

const AWAITING_HINT =
  "Член на групата е отбелязан „Няма да дойде“, затова групата не е в списъка, докато не се оправи.";

function ScopeAwards({
  eventId,
  categoryId,
  subcategoryId,
  title,
  people,
  seed,
}: {
  eventId: string;
  categoryId?: string;
  subcategoryId?: string;
  title: string;
  people: Map<string, Person>;
  seed: number | null;
}) {
  const category = useCategoryResults(eventId || undefined, categoryId);
  const subcategory = useSubcategoryResults(eventId || undefined, subcategoryId);
  const results = subcategoryId ? subcategory : category;

  const byPlace = results.data ? awardees(results.data) : [];
  const rows = seed === null ? byPlace : shuffledAwardees(byPlace, seed);
  const ties = results.data ? awardeeTies(results.data) : new Map<string, number>();
  const awaiting = results.data ? awaitingFixGroups(results.data) : [];

  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold">{title}</h2>
      {awaiting.length > 0 && (
        <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">
          <WarningHint text={AWAITING_HINT} />
          <p>
            Списъкът не е окончателен. Не са включени групите:{" "}
            <span className="font-medium">
              {awaiting.map((g) => g.name || "Група").join(", ")}
            </span>
            .
          </p>
        </div>
      )}
      {results.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : results.isError ? (
        <p className="text-sm text-destructive">
          {results.error instanceof Error
            ? results.error.message
            : "Резултатите не можаха да бъдат заредени"}
        </p>
      ) : rows.length === 0 ? (
        <p className="rounded-md border border-dashed py-6 text-center text-sm text-muted-foreground">
          Все още няма официални резултати.
        </p>
      ) : (
        <ol className="space-y-2">
          {rows.map((r) => (
            <AwardeeCard
              key={r.key}
              awardee={r}
              people={people}
              tie={ties.get(r.key)}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

function detailsOf(person: Person | undefined) {
  return [
    person?.grade != null ? `${person.grade} клас` : null,
    person?.school,
    person?.city,
  ].filter(Boolean);
}

/** One awardee: a participant, or a group with its members listed under its name. */
function AwardeeCard({
  awardee,
  people,
  tie,
}: {
  awardee: Awardee;
  people: Map<string, Person>;
  /** The index of the Duplicate's tint, when the total is shared. */
  tie: number | undefined;
}) {
  const tint = tie === undefined ? "bg-card" : TIE_COLORS[tie % TIE_COLORS.length];
  // The first place also calls up who accompanied them, each once for a group.
  const guardians =
    awardee.rank === 1
      ? uniqueGuardians(awardee.memberIds.map((id) => people.get(id)?.guardian))
      : [];
  return (
    <li className={`flex items-start gap-3 rounded-lg border p-3 ${tint}`}>
      <span className="inline-flex min-w-10 shrink-0 justify-center rounded-md bg-primary px-2 py-1 text-lg font-black tabular-nums text-primary-foreground">
        {awardee.rank}
      </span>
      <div className="min-w-0 flex-1">
        {awardee.group ? (
          <>
            <div className="text-base font-semibold leading-snug">
              {awardee.group.name || "Група"}
            </div>
            <ul className="mt-1 space-y-1">
              {awardee.memberIds.map((id) => {
                const person = people.get(id);
                const details = detailsOf(person);
                return (
                  <li key={id} className="leading-snug">
                    <div className="text-sm font-medium">{person?.name ?? id}</div>
                    {details.length > 0 && (
                      <div className="text-sm text-muted-foreground">
                        {details.join(" · ")}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <>
            <div className="text-base font-semibold leading-snug">
              {people.get(awardee.key)?.name ?? awardee.key}
            </div>
            {detailsOf(people.get(awardee.key)).length > 0 && (
              <div className="text-sm text-muted-foreground">
                {detailsOf(people.get(awardee.key)).join(" · ")}
              </div>
            )}
          </>
        )}
        {tie !== undefined && (
          <div className="mt-1 text-xs font-medium text-muted-foreground">
            Дубликат: същият резултат като друг отличен
          </div>
        )}
        {guardians.length > 0 && (
          <>
            <Separator className="my-2" />
            <ul className="space-y-0.5 text-sm">
              {guardians.map((g) => (
                <li key={`${g.type}:${g.name}`}>
                  <span className="text-muted-foreground">
                    {GUARDIAN_TYPE_LABELS[g.type]}:
                  </span>{" "}
                  <span className="font-medium">{g.name}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </li>
  );
}
