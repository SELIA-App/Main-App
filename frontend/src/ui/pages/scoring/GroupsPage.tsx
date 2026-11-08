import { useState, type FormEvent } from "react";
import { Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { isScoringAdmin, useMe } from "@/application/me";
import { useParticipantRows } from "@/application/registrations";
import { useAccessibleCategories } from "@/application/scoring";
import {
  useAssignParticipantGroup,
  useCreateParticipantGroup,
  useDeleteParticipantGroup,
  useParticipantGroups,
} from "@/application/scoringAdmin";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Button } from "@/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import { Input } from "@/ui/components/ui/input";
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
import { Badge } from "@/ui/components/ui/badge";
import { WarningHint } from "@/ui/components/scoring/WarningHint";
import { formatSofiaDateTime } from "@/lib/datetime";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
import { categoryMembers } from "@/ui/lib/turnInUnits";
import {
  ALL_LABELS,
  NO_LABEL,
  labelMix,
  matchesLabelFilter,
} from "@/ui/lib/categoryLabels";

const errMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Възникна неочаквана грешка";
const NO_GROUP = "__none__";

const NOT_COMING_IN_GROUP =
  "Член на групата е отбелязан „Няма да дойде“. Махнете го от групата, за да може тя да предава и да се оценява.";

/**
 * Participant groups per category, one tab each for the categories the viewer
 * works in: create and delete them and put participants in them. Membership
 * comes with the groups list, because the participant list shows it only to
 * `events:admin`. The server's rules show here too: no one marked „Няма да
 * дойде“ into a group, none into a full one, a group that has turned in keeps
 * its members, and after the category's deadline only the scoring admin
 * changes groups (then any group).
 */
export function GroupsPage() {
  const { eventId } = useScopedEvent();
  const categories = useAccessibleCategories(eventId || undefined);
  const [selectedId, setSelectedId] = useState("");
  const [name, setName] = useState("");
  const [search, setSearch] = useState("");
  // Narrows the people by label while forming groups; never changes the groups.
  const [labelFilter, setLabelFilter] = useState(ALL_LABELS);
  const tabs = categories.data ?? [];
  const categoryId =
    tabs.find((c) => c.id === selectedId)?.id ?? tabs[0]?.id ?? "";

  const category = tabs.find((c) => c.id === categoryId);
  const me = useMe();
  const isAdmin = isScoringAdmin(me.data);
  const deadline = category?.groupFormingDeadline ?? null;
  const closed = deadline !== null && Date.now() > new Date(deadline).getTime();
  // After the deadline the admin changes any group; before it nobody a turned-in one.
  const mayEdit = !closed || isAdmin;
  const overridesTurnIn = closed && isAdmin;
  const maxSize = category?.maxGroupSize ?? null;

  const groups = useParticipantGroups(eventId || undefined, categoryId || undefined);
  const participants = useParticipantRows(eventId || undefined);
  const create = useCreateParticipantGroup(eventId, categoryId);
  const remove = useDeleteParticipantGroup(eventId, categoryId);
  const assign = useAssignParticipantGroup(eventId, categoryId);

  const groupOf = new Map(
    (groups.data ?? []).flatMap((g) =>
      g.registrationIds.map((id) => [id, g.id] as const),
    ),
  );
  // Everyone with a participation in this category; its turn-in is read from
  // that participation, not from the person's main one.
  const memberEntries = categoryMembers(
    participants.data?.participants ?? [],
    categoryId,
  ).sort((a, b) =>
    a.row.basics.code.localeCompare(b.row.basics.code, "bg", { numeric: true }),
  );
  const members = memberEntries.map((m) => m.row);
  // Their label in this category helps the jury mix a group (e.g. design and concept).
  const labelNames = (category?.labels ?? []).map((l) => l.name);
  const labelOf = new Map(
    memberEntries.map((m) => [m.row.id, m.participation.categoryLabelName] as const),
  );
  const notComing = new Set(
    members.filter((p) => p.turnIn?.willAttend === false).map((p) => p.id),
  );
  const turnedIn = new Set(
    memberEntries.filter((m) => m.participation.turnedInAt).map((m) => m.row.id),
  );
  const groupTurnedIn = (groupId: string) =>
    (groups.data ?? [])
      .find((g) => g.id === groupId)
      ?.registrationIds.some((id) => turnedIn.has(id)) ?? false;
  const lockedGroup = (groupId: string | undefined) =>
    groupId !== undefined && groupTurnedIn(groupId) && !overridesTurnIn;
  const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  // Every token must appear, so "иван 12" narrows.
  const shown = members.filter((p) => {
    const haystack = [p.basics.code, p.basics.name]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return (
      tokens.every((token) => haystack.includes(token)) &&
      matchesLabelFilter(labelOf.get(p.id), labelFilter)
    );
  });

  const onCreate = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    create.mutate(trimmed, {
      onSuccess: () => setName(""),
      onError: (error) => toast.error(errMessage(error)),
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Оценяване"
        title="Групи участници"
        description="Създайте групи по категории и разпределете участниците в тях."
      />

      {categories.isLoading ? (
        <Skeleton className="h-9 w-full max-w-md" />
      ) : tabs.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Няма категории в това състезание.
          </CardContent>
        </Card>
      ) : tabs.length > 1 ? (
        <Tabs
          value={categoryId}
          onValueChange={(id) => {
            setSelectedId(id);
            setName("");
            setLabelFilter(ALL_LABELS);
          }}
        >
          <ModuleTabsList>
            {tabs.map((c) => (
              <ModuleTabsTrigger key={c.id} value={c.id}>
                {c.name}
              </ModuleTabsTrigger>
            ))}
          </ModuleTabsList>
        </Tabs>
      ) : (
        <h2 className="text-base font-semibold">{tabs[0]!.name}</h2>
      )}

      {!categoryId ? null : groups.isLoading || participants.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Групи</CardTitle>
              <CardDescription>
                {category?.isGroup
                  ? "Груповата категория предава и се оценява по групи: всички членове получават оценките на групата."
                  : "Категорията е индивидуална: групите тук не променят оценяването."}{" "}
                Група с участници не може да бъде изтрита.
                {maxSize !== null ? ` Най-много ${maxSize} членове в група.` : ""}
              </CardDescription>
              {deadline ? (
                <p
                  className={
                    closed
                      ? "rounded-md bg-[color-mix(in_oklab,var(--warning)_14%,transparent)] px-3 py-2 text-sm"
                      : "text-sm text-muted-foreground"
                  }
                >
                  {closed
                    ? `Срокът за промяна на групите изтече на ${formatSofiaDateTime(deadline)}. Вече само Админ оценяване може да ги променя.`
                    : `Групите могат да се променят до ${formatSofiaDateTime(deadline)}.`}
                </p>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={onCreate} className="flex max-w-md gap-2">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Име на нова група"
                  aria-label="Име на нова група"
                />
                <Button
                  type="submit"
                  disabled={!mayEdit || !name.trim() || create.isPending}
                >
                  Добави
                </Button>
              </form>
              {(groups.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Все още няма групи в тази категория.
                </p>
              ) : (
                <ul className="divide-y rounded-md border">
                  {(groups.data ?? []).map((g) => (
                    <li
                      key={g.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                    >
                      <span className="font-medium">{g.name}</span>
                      {labelNames.length > 0 ? (
                        <span className="text-xs text-muted-foreground">
                          {labelMix(
                            g.registrationIds.map((id) => labelOf.get(id)),
                            labelNames,
                          )}
                        </span>
                      ) : null}
                      {g.registrationIds.some((id) => notComing.has(id)) ? (
                        <WarningHint text={NOT_COMING_IN_GROUP} />
                      ) : null}
                      {groupTurnedIn(g.id) ? (
                        <Badge variant="success">Предала</Badge>
                      ) : null}
                      <span className="ml-auto tabular-nums text-muted-foreground">
                        {maxSize !== null
                          ? `${g.registrationIds.length} / ${maxSize} участници`
                          : `${g.registrationIds.length} участници`}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Изтрий група ${g.name}`}
                        disabled={!mayEdit || remove.isPending}
                        onClick={() =>
                          remove.mutate(g.id, {
                            onError: (error) => toast.error(errMessage(error)),
                          })
                        }
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-wrap items-center gap-3">
              <CardTitle className="text-base">Участници</CardTitle>
              {labelNames.length > 0 ? (
                <Select value={labelFilter} onValueChange={setLabelFilter}>
                  <SelectTrigger className="w-48" aria-label="Филтър по етикет">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_LABELS}>Всички етикети</SelectItem>
                    {labelNames.map((label) => (
                      <SelectItem key={label} value={label}>
                        {label}
                      </SelectItem>
                    ))}
                    <SelectItem value={NO_LABEL}>Без етикет</SelectItem>
                  </SelectContent>
                </Select>
              ) : null}
              <div className="relative ml-auto w-full sm:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Търсене по код или име…"
                  aria-label="Търсене на участник"
                  className="pl-8"
                />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {members.length === 0 ? (
                <p className="px-6 py-8 text-center text-sm text-muted-foreground">
                  Няма участници в тази категория.
                </p>
              ) : shown.length === 0 ? (
                <p className="px-6 py-8 text-center text-sm text-muted-foreground">
                  Няма участници по това търсене или етикет.
                </p>
              ) : (
                <ul className="divide-y">
                  {shown.map((p) => {
                    const current = groupOf.get(p.id);
                    const isNotComing = notComing.has(p.id);
                    return (
                    <li
                      key={p.id}
                      className="flex flex-wrap items-center gap-3 px-6 py-2 text-sm"
                    >
                      <span className="w-16 font-mono tabular-nums">
                        {p.basics.code}
                      </span>
                      <span className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="truncate font-medium">
                          {p.basics.name ?? "—"}
                        </span>
                        {labelOf.get(p.id) ? (
                          <Badge variant="outline" className="shrink-0">
                            {labelOf.get(p.id)}
                          </Badge>
                        ) : null}
                        {isNotComing ? (
                          <Badge variant="neutral" className="shrink-0">
                            Няма да дойде
                          </Badge>
                        ) : null}
                      </span>
                      <Select
                        value={current ?? NO_GROUP}
                        disabled={
                          !mayEdit || assign.isPending || lockedGroup(current)
                        }
                        onValueChange={(value) =>
                          assign.mutate(
                            {
                              registrationId: p.id,
                              groupId: value === NO_GROUP ? null : value,
                            },
                            { onError: (error) => toast.error(errMessage(error)) },
                          )
                        }
                      >
                        <SelectTrigger
                          className="w-48"
                          aria-label={`Група на ${p.basics.code}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NO_GROUP}>Без група</SelectItem>
                          {(groups.data ?? []).map((g) => {
                            const full =
                              maxSize !== null &&
                              g.id !== current &&
                              g.registrationIds.length >= maxSize;
                            return (
                              <SelectItem
                                key={g.id}
                                value={g.id}
                                // Nobody marked „Няма да дойде“ goes into a group.
                                disabled={
                                  g.id !== current &&
                                  (isNotComing || full || lockedGroup(g.id))
                                }
                              >
                                {g.name}
                                {full ? " (пълна)" : ""}
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
