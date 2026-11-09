import { type ReactNode, useMemo, useState } from "react";
import { Shuffle } from "lucide-react";
import { useSubcategories } from "@/application/categories";
import { useCategories } from "@/application/events";
import { canWatchAllScoring, useMe } from "@/application/me";
import { useParticipantRows } from "@/application/registrations";
import {
  useCategoryResults,
  useSubcategoryResults,
} from "@/application/scoringResults";
import type { ParticipantRowDto } from "@/core/entities";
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
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
import { WarningHint } from "@/ui/components/scoring/WarningHint";
import { awardees, awardeeTies, inAwardOrder, shuffled, type Awardee } from "@/ui/lib/awards";
import { awaitingFixGroups } from "@/ui/lib/rankingRows";
import { TIE_COLORS } from "@/ui/lib/scoringBoard";

/** What is read out on stage for one participant. */
interface Person {
  name: string;
  grade: number | null;
  school: string;
  city: string;
}

function personOf(row: ParticipantRowDto): Person {
  const { basics } = row;
  return {
    name:
      [basics.givenName, basics.middleName, basics.familyName]
        .filter(Boolean)
        .join(" ") ||
      basics.name ||
      `#${basics.code}`,
    grade: basics.grade,
    school: basics.school?.name ?? "",
    city: basics.settlement ?? basics.school?.settlement ?? "",
  };
}

/**
 * The awards on the last day, built for a phone: per category (main ones, then
 * the additional ones), a category with divisions one division at a time from
 * a dropdown, the Top-N or
 * the first 10 places, with place, name, grade, school and city. A group is one
 * awardee with its members listed under its name. „Разбъркай“ hides the places
 * and lists the same awardees in a random order, for calling them up on stage.
 */
export function AwardsPage() {
  const me = useMe();
  const { eventId } = useScopedEvent();
  const categories = useCategories(eventId || undefined);
  const participants = useParticipantRows(eventId || undefined);
  const [categoryId, setCategoryId] = useState<string>();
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
  const selected = scored.find((c) => c.id === categoryId) ?? scored[0];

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
        actions={
          <div className="flex gap-2">
            {seed !== null && (
              <Button variant="outline" onClick={() => setSeed(null)}>
                По места
              </Button>
            )}
            <Button
              variant={seed === null ? "outline" : "default"}
              onClick={() => setSeed(Math.floor(Math.random() * 2 ** 32))}
            >
              <Shuffle /> {seed === null ? "Разбъркай" : "Разбъркай отново"}
            </Button>
          </div>
        }
      />

      {categories.isLoading || participants.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : !selected ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Няма категории с критерии за оценяване.
          </CardContent>
        </Card>
      ) : (
        <CategoryAwards
          key={selected.id}
          // A dropdown rather than tabs: many categories wrap into rows on a phone.
          picker={
            <Select value={selected.id} onValueChange={setCategoryId}>
              <SelectTrigger className="w-full bg-card sm:w-72" aria-label="Категория">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {scored.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.additionalOnly ? `${c.name} · допълнителна` : c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
          eventId={eventId}
          categoryId={selected.id}
          categoryName={selected.name}
          isGroup={selected.isGroup === true}
          people={people}
          seed={seed}
        />
      )}
    </div>
  );
}

/**
 * One category. A division (subcategory) has its own ranking, so with divisions
 * one is picked from the dropdown and there is no list for the whole category;
 * a group category has none and is awarded as a whole.
 */
function CategoryAwards({
  picker,
  eventId,
  categoryId,
  categoryName,
  isGroup,
  people,
  seed,
}: {
  picker: ReactNode;
  eventId: string;
  categoryId: string;
  categoryName: string;
  isGroup: boolean;
  people: Map<string, Person>;
  seed: number | null;
}) {
  const subcategories = useSubcategories(isGroup ? undefined : categoryId);
  const divisions = isGroup ? [] : (subcategories.data ?? []);
  const [divisionId, setDivisionId] = useState<string>();
  const division = divisions.find((s) => s.id === divisionId) ?? divisions[0];

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        {picker}
        {division && (
          <Select value={division.id} onValueChange={setDivisionId}>
            <SelectTrigger className="w-full bg-card sm:w-56" aria-label="Подкатегория">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {divisions.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {!isGroup && subcategories.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : division ? (
        <ScopeAwards
          key={division.id}
          eventId={eventId}
          subcategoryId={division.id}
          title={`${categoryName} · ${division.name}`}
          people={people}
          seed={seed}
        />
      ) : (
        <ScopeAwards
          eventId={eventId}
          categoryId={categoryId}
          title={categoryName}
          people={people}
          seed={seed}
        />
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
  const rows = seed === null ? byPlace : shuffled(byPlace, seed);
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
              showPlace={seed === null}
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
  showPlace,
  tie,
}: {
  awardee: Awardee;
  people: Map<string, Person>;
  showPlace: boolean;
  /** The index of the Duplicate's tint, when the total is shared. */
  tie: number | undefined;
}) {
  const tint = tie === undefined ? "bg-card" : TIE_COLORS[tie % TIE_COLORS.length];
  return (
    <li className={`flex items-start gap-3 rounded-lg border p-3 ${tint}`}>
      {showPlace && (
        <span className="inline-flex min-w-10 shrink-0 justify-center rounded-md bg-primary px-2 py-1 text-lg font-black tabular-nums text-primary-foreground">
          {awardee.rank}
        </span>
      )}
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
      </div>
    </li>
  );
}
