import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { useCategories } from "@/application/events";
import { useSubcategories } from "@/application/categories";
import { useScoringOverview } from "@/application/scoring";
import {
  useCategoryResults,
  useSubcategoryResults,
} from "@/application/scoringResults";
import type { ParticipantResultDto, ScopeResultsDto } from "@/core/entities";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Card, CardContent } from "@/ui/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { ScoringTabsList, ScoringTabsTrigger } from "@/ui/components/scoring/ScoringTabs";
import { Tabs } from "@/ui/components/ui/tabs";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

const ALL = "__all__";

/**
 * Ranking of the selected event, with the public CSV export. A juror sees only
 * the categories they are assigned to (the server refuses the rest). The
 * "Всички" tab stacks every category's ranking.
 */
export function RankingPage() {
  const { eventId } = useScopedEvent();
  const categories = useCategories(eventId || undefined);
  const overview = useScoringOverview(eventId || undefined);
  const allowed = new Set((overview.data?.scopes ?? []).map((s) => s.categoryId));
  const scored = (categories.data ?? []).filter(
    (c) => c.criteria?.length && allowed.has(c.id),
  );
  const [tab, setTab] = useState(ALL);
  const selected = scored.find((c) => c.id === tab);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Оценяване"
        title="Класиране"
        description="Класиране по категории с разбивка по критерии."
      />

      {categories.isLoading || overview.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : scored.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Няма категории с критерии за оценяване.
          </CardContent>
        </Card>
      ) : (
        <>
          <Tabs value={selected ? selected.id : ALL} onValueChange={setTab}>
            <ScoringTabsList>
              <ScoringTabsTrigger value={ALL}>Всички</ScoringTabsTrigger>
              {scored.map((c) => (
                <ScoringTabsTrigger key={c.id} value={c.id}>
                  {c.name}
                </ScoringTabsTrigger>
              ))}
            </ScoringTabsList>
          </Tabs>

          {selected ? (
            <CategoryRanking
              key={selected.id}
              eventId={eventId}
              category={selected}
            />
          ) : (
            scored.map((c) => (
              <CategoryRanking key={c.id} eventId={eventId} category={c} stacked />
            ))
          )}
        </>
      )}
    </div>
  );
}

/**
 * One category's ranking. On its own tab it can narrow to a grade group;
 * stacked under "Всички" it shows the whole category under its name.
 */
function CategoryRanking({
  eventId,
  category,
  stacked = false,
}: {
  eventId: string;
  category: { id: string; name: string };
  stacked?: boolean;
}) {
  const [subcategoryId, setSubcategoryId] = useState(ALL);
  const subcategories = useSubcategories(stacked ? undefined : category.id);

  const useSub = subcategoryId !== ALL;
  const catResults = useCategoryResults(
    eventId || undefined,
    useSub ? undefined : category.id,
  );
  const subResults = useSubcategoryResults(
    eventId || undefined,
    useSub ? subcategoryId : undefined,
  );
  const active = useSub ? subResults : catResults;

  const exportButton = active.data ? (
    <Button
      variant="outline"
      className="ml-auto"
      onClick={() => exportCsv(active.data!, category.name)}
    >
      <Download /> Експорт на CSV
    </Button>
  ) : null;

  return (
    <section className="space-y-3">
      {stacked ? (
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-base font-semibold">{category.name}</h2>
          {exportButton}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Select
            value={subcategoryId}
            onValueChange={setSubcategoryId}
            disabled={(subcategories.data ?? []).length === 0}
          >
            <SelectTrigger className="w-56 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Цялата категория</SelectItem>
              {(subcategories.data ?? []).map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {exportButton}
        </div>
      )}

      {active.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : active.isError ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-destructive">
            {active.error instanceof Error
              ? active.error.message
              : "Резултатите не можаха да бъдат заредени"}
          </CardContent>
        </Card>
      ) : active.data ? (
        <ResultsTable data={active.data} />
      ) : null}
    </section>
  );
}

function ResultsTable({ data }: { data: ScopeResultsDto }) {
  const codeOf = useMemo(() => {
    const map = new Map(data.registrations.map((r) => [r.id, r.code]));
    return (id: string) => map.get(id) ?? id;
  }, [data.registrations]);

  const juryCriteria = data.criteria.filter((c) => !c.isAutomatic);
  const topN = new Set(data.results.topNRegistrationIds);
  const rows = orderParticipants(data.results.participants, topN);

  if (rows.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          Все още няма участници в този обхват.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">Място</th>
              <th className="px-4 py-2 font-medium">Номер</th>
              {juryCriteria.map((c) => (
                <th key={c.id} className="px-4 py-2 text-right font-medium">
                  {c.name}
                </th>
              ))}
              <th className="px-4 py-2 text-right font-medium">Жури</th>
              <th className="px-4 py-2 text-right font-medium">Външна оценка</th>
              <th className="px-4 py-2 text-right font-medium">Общо</th>
              <th className="px-4 py-2 font-medium">Статус</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.registrationId}
                className={
                  topN.has(r.registrationId)
                    ? "border-b bg-[color-mix(in_oklab,var(--success)_12%,transparent)]"
                    : "border-b"
                }
              >
                <td className="px-4 py-2 tabular-nums">{r.rank ?? "—"}</td>
                <td className="px-4 py-2 font-mono tabular-nums">
                  #{codeOf(r.registrationId)}
                </td>
                {juryCriteria.map((c) => (
                  <td
                    key={c.id}
                    className="px-4 py-2 text-right tabular-nums text-muted-foreground"
                  >
                    {r.criteriaAverages[c.id]?.toFixed(2) ?? "—"}
                  </td>
                ))}
                <td className="px-4 py-2 text-right tabular-nums">
                  {r.juryTotal.toFixed(2)}
                </td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {r.externalTotal.toFixed(2)}
                </td>
                <td className="px-4 py-2 text-right font-medium tabular-nums">
                  {r.total.toFixed(2)}
                </td>
                <td className="px-4 py-2">
                  <StatusBadge participant={r} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

function StatusBadge({ participant }: { participant: ParticipantResultDto }) {
  if (participant.status === "official") {
    return <Badge variant="success">Официален</Badge>;
  }
  return (
    <Badge className="bg-muted text-muted-foreground">
      В очакване · {participant.eligibleJuryCount} оценени
    </Badge>
  );
}

function exportCsv(data: ScopeResultsDto, scopeName: string) {
  const codeOf = new Map(data.registrations.map((r) => [r.id, r.code]));
  const juryCriteria = data.criteria.filter((c) => !c.isAutomatic);
  const header = [
    "Място",
    "Номер",
    ...juryCriteria.map((c) => c.name),
    "Жури",
    "Външна оценка",
    "Общо",
    "Статус",
  ];
  const topN = new Set(data.results.topNRegistrationIds);
  const rows = orderParticipants(data.results.participants, topN)
    .map((r) => [
      r.rank ?? "",
      codeOf.get(r.registrationId) ?? r.registrationId,
      ...juryCriteria.map((c) => r.criteriaAverages[c.id]?.toFixed(2) ?? ""),
      r.juryTotal.toFixed(2),
      r.externalTotal.toFixed(2),
      r.total.toFixed(2),
      r.status,
    ]);

  const escape = (v: unknown) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [header, ...rows].map((row) => row.map(escape).join(",")).join("\n");

  const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `results-${scopeName}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Frozen Top-N qualifiers first; everyone else follows by their own total. */
function orderParticipants(
  participants: ParticipantResultDto[],
  topN: Set<string>,
): ParticipantResultDto[] {
  return [...participants].sort((a, b) => {
    const aIsTopN = topN.has(a.registrationId);
    const bIsTopN = topN.has(b.registrationId);
    if (aIsTopN !== bIsTopN) return aIsTopN ? -1 : 1;
    if (aIsTopN && bIsTopN && a.rank !== b.rank) {
      if (a.rank === null) return 1;
      if (b.rank === null) return -1;
      return a.rank - b.rank;
    }
    return b.total - a.total;
  });
}
