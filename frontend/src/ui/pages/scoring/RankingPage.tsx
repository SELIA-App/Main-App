import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { useCategories } from "@/application/events";
import { canWatchAllScoring, useMe } from "@/application/me";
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
import { ModuleTabsList, ModuleTabsTrigger } from "@/ui/components/admin/ModuleTabs";
import { Tabs } from "@/ui/components/ui/tabs";
import { GROUP_NOT_COMING_HINT } from "@/ui/components/scoring/ScoringBoardTable";
import { WarningHint } from "@/ui/components/scoring/WarningHint";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
import { formatPoints, TIE_COLORS, tieGroups, tieKey } from "@/ui/lib/scoringBoard";
import { awaitingFixGroups, rankingRows, type RankingRow } from "@/ui/lib/rankingRows";


/**
 * Ranking of the selected event, with the public CSV export for the scoring
 * admin and coordinators. A juror sees only the categories they are assigned
 * to (the server refuses the rest) and exports nothing.
 */
export function RankingPage() {
  const { eventId } = useScopedEvent();
  const mayExport = canWatchAllScoring(useMe().data);
  const categories = useCategories(eventId || undefined);
  const overview = useScoringOverview(eventId || undefined);
  const allowed = new Set((overview.data?.scopes ?? []).map((s) => s.categoryId));
  const scored = (categories.data ?? []).filter(
    (c) => c.criteria?.length && allowed.has(c.id),
  );
  const [tab, setTab] = useState<string>();
  // The first category until another tab is picked.
  const selected = scored.find((c) => c.id === tab) ?? scored[0];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Оценяване"
        title="Класиране"
        description="Класиране по категории с разбивка по критерии."
      />

      {categories.isLoading || overview.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : !selected ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Няма категории с критерии за оценяване.
          </CardContent>
        </Card>
      ) : (
        <>
          <Tabs value={selected.id} onValueChange={setTab}>
            <ModuleTabsList>
              {scored.map((c) => (
                <ModuleTabsTrigger key={c.id} value={c.id}>
                  {c.name}
                </ModuleTabsTrigger>
              ))}
            </ModuleTabsList>
          </Tabs>

          <CategoryRanking
            key={selected.id}
            eventId={eventId}
            category={selected}
            mayExport={mayExport}
          />
        </>
      )}
    </div>
  );
}

/** One category's ranking, or one division's when it has divisions. */
function CategoryRanking({
  eventId,
  category,
  mayExport,
}: {
  eventId: string;
  category: { id: string; name: string; isGroup?: boolean };
  mayExport: boolean;
}) {
  // A division has its own ranking; a group category has none and is ranked whole.
  const isGroup = category.isGroup === true;
  const subcategories = useSubcategories(isGroup ? undefined : category.id);
  const divisions = isGroup ? [] : (subcategories.data ?? []);
  const [divisionId, setDivisionId] = useState<string>();
  const division = divisions.find((s) => s.id === divisionId) ?? divisions[0];
  const divisionsLoading = !isGroup && subcategories.isLoading;

  const catResults = useCategoryResults(
    eventId || undefined,
    division || divisionsLoading ? undefined : category.id,
  );
  const subResults = useSubcategoryResults(eventId || undefined, division?.id);
  const active = division ? subResults : catResults;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {division ? (
          <Select value={division.id} onValueChange={setDivisionId}>
            <SelectTrigger className="w-56 bg-card" aria-label="Възрастова група">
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
        ) : null}
        {mayExport && active.data ? (
          <Button
            variant="outline"
            className="ml-auto"
            onClick={() => exportCsv(active.data!, category.name)}
          >
            <Download /> Експорт на CSV
          </Button>
        ) : null}
      </div>

      {active.isLoading || divisionsLoading ? (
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
  // A group category: one place per group, its members under its name.
  const units = rankingRows(data);
  const rows = orderParticipants(
    units.map((u) => u.result),
    topN,
  );
  const unitOf = new Map(units.map((u) => [u.result.registrationId, u]));
  const hasGroups = (data.groups ?? []).length > 0;
  // Duplicates among the official results (groups, not their members), tinted as on the board.
  const ties = tieGroups(
    units.filter((u) => u.result.status === "official").map((u) => u.result),
  );
  const tieTint = (r: ParticipantResultDto) => {
    if (r.status !== "official") return "";
    const group = ties.get(tieKey(r.total));
    return group === undefined ? "" : TIE_COLORS[group % TIE_COLORS.length];
  };

  const awaiting = awaitingFixGroups(data);

  if (rows.length === 0 && awaiting.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          Все още няма участници в този обхват.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
    {rows.length > 0 && (
    <Card>
      <CardContent className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">Място</th>
              <th className="px-4 py-2 font-medium">
                {hasGroups ? "Група" : "Номер"}
              </th>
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
                <td className={`px-4 py-2 tabular-nums ${tieTint(r)}`}>
                  {r.rank ?? "—"}
                </td>
                <td className="px-4 py-2">
                  <UnitLabel
                    unit={unitOf.get(r.registrationId)}
                    code={codeOf(r.registrationId)}
                  />
                </td>
                {juryCriteria.map((c) => (
                  <td
                    key={c.id}
                    className="px-4 py-2 text-right tabular-nums text-muted-foreground"
                  >
                    {formatPoints(r.criteriaAverages[c.id])}
                  </td>
                ))}
                <td className="px-4 py-2 text-right tabular-nums">
                  {formatPoints(r.juryTotal)}
                </td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {formatPoints(r.externalTotal)}
                </td>
                <td
                  className={`px-4 py-2 text-right font-medium tabular-nums ${tieTint(r)}`}
                  title={tieTint(r) ? "Дубликат: същият общ резултат като друг участник" : undefined}
                >
                  {formatPoints(r.total)}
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
    )}
    {awaiting.length > 0 && (
      <Card>
        <CardContent className="space-y-2 p-4">
          <h3 className="text-sm font-medium">Чакат оправяне</h3>
          <ul className="divide-y text-sm">
            {awaiting.map((g) => (
              <li key={g.id} className="flex items-center gap-2 py-2">
                <WarningHint text={GROUP_NOT_COMING_HINT} />
                <span className="font-medium">{g.name || "Група"}</span>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {g.codes.map((c) => `#${c}`).join(", ")}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    )}
    </div>
  );
}

/** The participant's number, or the group's name with its members' numbers. */
function UnitLabel({ unit, code }: { unit: RankingRow | undefined; code: string }) {
  if (unit?.group) {
    return (
      <span className="block leading-tight">
        <span className="font-medium">{unit.group.name || "Група"}</span>
        <span className="block font-mono text-xs text-muted-foreground tabular-nums">
          {unit.group.codes.map((c) => `#${c}`).join(", ")}
        </span>
      </span>
    );
  }
  return <span className="font-mono tabular-nums">#{code}</span>;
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
  const units = rankingRows(data);
  const unitOf = new Map(units.map((u) => [u.result.registrationId, u]));
  const hasGroups = (data.groups ?? []).length > 0;
  const header = [
    "Място",
    ...(hasGroups ? ["Група"] : []),
    "Номер",
    ...juryCriteria.map((c) => c.name),
    "Жури",
    "Външна оценка",
    "Общо",
    "Статус",
  ];
  const topN = new Set(data.results.topNRegistrationIds);
  const rows = orderParticipants(
    units.map((u) => u.result),
    topN,
  )
    .map((r) => [
      r.rank ?? "",
      ...(hasGroups ? [unitOf.get(r.registrationId)?.group?.name ?? ""] : []),
      unitOf.get(r.registrationId)?.group?.codes.join(" ") ??
        codeOf.get(r.registrationId) ??
        r.registrationId,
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

/**
 * Frozen Top-N qualifiers first, then everyone else; each block by the
 * server's place (ties share it, the next one skips), those without a place
 * (pending) last, by their own total.
 */
function orderParticipants(
  participants: ParticipantResultDto[],
  topN: Set<string>,
): ParticipantResultDto[] {
  return [...participants].sort((a, b) => {
    const aIsTopN = topN.has(a.registrationId);
    const bIsTopN = topN.has(b.registrationId);
    if (aIsTopN !== bIsTopN) return aIsTopN ? -1 : 1;
    if (a.rank !== b.rank) {
      if (a.rank === null) return 1;
      if (b.rank === null) return -1;
      return a.rank - b.rank;
    }
    return b.total - a.total;
  });
}
