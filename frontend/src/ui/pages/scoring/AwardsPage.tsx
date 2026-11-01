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
import { awardees, shuffled } from "@/ui/lib/awards";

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
 * The awards on the last day, built for a phone: per category, or one of its
 * subcategories picked from a dropdown, the Top-N or the first 10 places, with
 * place, name, grade, school and city. „Разбъркай“ hides the places and lists the same people in a
 * random order, for calling them up on stage.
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
  const scored = (categories.data ?? []).filter((c) => c.criteria?.length);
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
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
          eventId={eventId}
          categoryId={selected.id}
          categoryName={selected.name}
          people={people}
          seed={seed}
        />
      )}
    </div>
  );
}

/** The whole category's ranking. */
const ALL = "__all__";

/**
 * One category, or one of its subcategories picked from the dropdown, which
 * stands beside the category's `picker` from a tablet up.
 */
function CategoryAwards({
  picker,
  eventId,
  categoryId,
  categoryName,
  people,
  seed,
}: {
  picker: ReactNode;
  eventId: string;
  categoryId: string;
  categoryName: string;
  people: Map<string, Person>;
  seed: number | null;
}) {
  const subcategories = useSubcategories(categoryId);
  const [subcategoryId, setSubcategoryId] = useState(ALL);
  const list = subcategories.data ?? [];
  const subcategory = list.find((s) => s.id === subcategoryId);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        {picker}
        {list.length > 0 && (
          <Select value={subcategoryId} onValueChange={setSubcategoryId}>
            <SelectTrigger className="w-full bg-card sm:w-56" aria-label="Подкатегория">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Цялата категория</SelectItem>
              {list.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      <ScopeAwards
        key={subcategory?.id ?? ALL}
        eventId={eventId}
        categoryId={subcategory ? undefined : categoryId}
        subcategoryId={subcategory?.id}
        title={subcategory ? `${categoryName} · ${subcategory.name}` : categoryName}
        people={people}
        seed={seed}
      />
    </div>
  );
}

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

  const byPlace = results.data ? awardees(results.data.results) : [];
  const rows = seed === null ? byPlace : shuffled(byPlace, seed);

  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold">{title}</h2>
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
          {rows.map((r) => {
            const person = people.get(r.registrationId);
            const details = [
              person?.grade != null ? `${person.grade} клас` : null,
              person?.school,
              person?.city,
            ].filter(Boolean);
            return (
              <li
                key={r.registrationId}
                className="flex items-start gap-3 rounded-lg border bg-card p-3"
              >
                {seed === null && (
                  <span className="inline-flex min-w-10 shrink-0 justify-center rounded-md bg-primary px-2 py-1 text-lg font-black tabular-nums text-primary-foreground">
                    {r.rank}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-base font-semibold leading-snug">
                    {person?.name ?? r.registrationId}
                  </div>
                  {details.length > 0 && (
                    <div className="text-sm text-muted-foreground">
                      {details.join(" · ")}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
