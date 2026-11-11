import { useEffect, useState, type ReactNode } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { useSubcategoryNames } from "@/application/events";
import { useMe, canManageTurnIn } from "@/application/me";
import { useAccessibleCategories } from "@/application/scoring";
import { formatSofiaDateTime, formatSofiaRelativeDateTime } from "@/lib/datetime";
import {
  useSetTurnedIn,
  useTurnInLiveChanges,
  useTurnInParticipants,
} from "@/application/turnIns";
import type { TurnInParticipantDto } from "@/core/entities";
import { OpsTable } from "@/ui/components/accommodation/OpsTable";
import { LiveRefreshIndicator } from "@/ui/components/LiveRefreshIndicator";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { FilterBar } from "@/ui/components/filters/FilterBar";
import { FilterChip, FilterSelect } from "@/ui/components/filters/ListFilters";
import { ModuleTabsList, ModuleTabsTrigger } from "@/ui/components/admin/ModuleTabs";
import { Button } from "@/ui/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { Tabs } from "@/ui/components/ui/tabs";
import { useIsMobile } from "@/ui/hooks/use-mobile";
import { LeavingRing } from "@/ui/components/LeavingRing";
import { useLiveHighlight } from "@/ui/hooks/useLiveHighlight";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
import { WarningHint } from "@/ui/components/scoring/WarningHint";
import { turnInUnits, type TurnInUnit } from "@/ui/lib/turnInUnits";

interface BaseRow {
  p: TurnInParticipantDto;
  category: string;
  subcategory: string;
}

/** A participant, or in a group category the whole group (its first member stands for it). */
type Row = BaseRow & Pick<TurnInUnit<BaseRow>, "group" | "blocked">;

const NO_GROUP_HINT =
  "Участникът няма група. В груповата категория се предава само цялата група — първо го сложете в група в „Групи участници“.";
const NOT_COMING_IN_GROUP =
  "Член на групата е отбелязан „Няма да дойде“. Махнете го от групата или махнете отбелязването, за да може групата да предаде.";

/** The tab with every category. */
const ALL = "__all__";

interface Filters {
  search?: string;
  /** `null` once the „Всички“ tab is chosen over the single-category default. */
  categoryId?: string | null;
  subcategoryId?: string;
  /** `yes` | `no` | `unarrived` (turned in, but no arrival recorded) */
  turnedIn?: string;
}

/**
 * `Предадени работи`: the desk marks who turned in their work, mostly from a
 * phone, so on a narrow screen each participant is a card with a big toggle.
 */
export function TurnInPage() {
  const isMobile = useIsMobile();
  const me = useMe();
  const allowed = canManageTurnIn(me.data);
  const { eventId, isLoading: eventLoading } = useScopedEvent();
  const participants = useTurnInParticipants(eventId || undefined, allowed);
  const categories = useAccessibleCategories(eventId || undefined);
  const update = useSetTurnedIn(eventId);
  const [filters, setFilters] = useState<Filters>({});
  const set = (patch: Filters) => setFilters((f) => ({ ...f, ...patch }));

  const categoryOptions = categories.data ?? [];
  // Whoever works in a single category starts filtered to it.
  const categoryId =
    filters.categoryId === undefined
      ? categoryOptions.length === 1
        ? categoryOptions[0]!.id
        : undefined
      : (filters.categoryId ?? undefined);
  const categoryName = new Map(categoryOptions.map((c) => [c.id, c.name]));
  const subcategoryNames = useSubcategoryNames(categoryOptions.map((c) => c.id));
  // Within a category its grade groups; across categories each is prefixed
  // with its category, since the group names repeat.
  const subcategoryOptions = subcategoryNames.list
    .filter((s) => !categoryId || s.categoryId === categoryId)
    .map((s) => ({
      value: s.id,
      label: categoryId
        ? s.name
        : `${categoryName.get(s.categoryId) ?? ""} · ${s.name}`,
    }));

  // One line per participation: someone in two categories is on the desk in
  // each, with that category's own state. A group category's groups are one
  // line each, „Няма да дойде“ last, out of the way.
  const groupCategoryIds = new Set(
    categoryOptions.filter((c) => c.isGroup).map((c) => c.id),
  );
  const all: Row[] = turnInUnits(
    (participants.data ?? [])
      .filter((p) => p.categoryId)
      .map((p) => ({
        p,
        category: p.categoryId ? (categoryName.get(p.categoryId) ?? "") : "",
        subcategory: p.subcategoryId
          ? (subcategoryNames.names.get(p.subcategoryId) ?? "")
          : "",
      })),
    groupCategoryIds,
  ).map((unit) => ({ ...unit.row, group: unit.group, blocked: unit.blocked }));
  const inCategory = all.filter(
    (r) =>
      (!categoryId || r.p.categoryId === categoryId) &&
      (!filters.subcategoryId || r.p.subcategoryId === filters.subcategoryId),
  );
  const turnedInCount = inCategory.filter((r) => r.p.turnedInAt !== null).length;
  // Whose work is still awaited: not those marked „Няма да дойде“.
  const expectedCount = inCategory.filter(
    (r) => r.p.willAttend || r.p.turnedInAt !== null,
  ).length;
  const unarrivedCount = inCategory.filter(
    (r) => r.p.turnedInAt !== null && !r.p.attended,
  ).length;
  const tokens = (filters.search ?? "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const live = useLiveHighlight();
  const matchesFilters = (r: Row) => {
    if (filters.turnedIn === "unarrived") {
      if (r.p.turnedInAt === null || r.p.attended) return false;
    } else if (filters.turnedIn === "no" && !r.p.willAttend) {
      return false;
    } else if (
      filters.turnedIn &&
      (r.p.turnedInAt !== null) !== (filters.turnedIn === "yes")
    ) {
      return false;
    }
    // Every token must appear, so "иван 12" narrows; a group by any member too.
    const haystack = [
      r.p.code,
      r.p.fullName,
      r.category,
      r.subcategory,
      r.group?.name ?? "",
      ...(r.group?.members.flatMap((m) => [m.code, m.fullName]) ?? []),
    ]
      .join(" ")
      .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  };
  // Changed by another desk while on screen: stays while highlighted.
  const rows = inCategory.filter(
    (r) => live.isKept(r.p.participationId) || matchesFilters(r),
  );
  /** Kept on screen only while highlighted: a ring counts down to its going. */
  const leaving = (r: Row) =>
    live.isKept(r.p.participationId) && !matchesFilters(r);
  const leavingRing = (r: Row) =>
    leaving(r) ? (
      <LeavingRing startedAt={live.startedAt(r.p.participationId)} />
    ) : null;
  // The category tab is not a filter to clear.
  const hasFilters = Object.entries(filters).some(
    ([key, value]) => key !== "categoryId" && value !== undefined && value !== "",
  );

  // Rows being saved. Others stay clickable, so the desk can mark one after
  // another without waiting.
  const [saving, setSaving] = useState<ReadonlySet<string>>(() => new Set());
  const isSaving = (r: Row) => saving.has(r.p.participationId);
  // What the other desks mark shows within seconds, without reloading the list.
  const liveStatus = useTurnInLiveChanges(eventId, allowed && Boolean(participants.data), {
    saving,
    onChanged: live.highlight,
  });
  useEffect(() => live.setVisible(rows.map((r) => r.p.participationId)));

  async function toggle(r: Row, turnedIn: boolean) {
    if (r.blocked) return;
    const id = r.p.participationId;
    const categoryId = r.p.categoryId;
    if (!categoryId) return;
    setSaving((prev) => new Set(prev).add(id));
    try {
      // Each click awaits its own call: `mutate`'s callbacks fire only for the latest.
      await update.mutateAsync({
        registrationId: r.p.registrationId,
        participationId: id,
        isMain: r.p.isMain,
        categoryId,
        turnedIn,
      });
      toast.success(
        turnedIn
          ? r.group
            ? `Работата на група „${r.group.name}“ е отбелязана като предадена`
            : "Работата е отбелязана като предадена"
          : "Отбелязването е премахнато",
      );
      if (turnedIn && r.group && r.group.members.some((m) => !m.attended)) {
        toast.warning(
          `Някои членове на група „${r.group.name}“ не са отбелязани като пристигнали в Регистратурата. Проверете там дали са дошли.`,
        );
      } else if (turnedIn && !r.group && !r.p.attended) {
        toast.warning(
          `${r.p.fullName || r.p.code} не е отбелязан като пристигнал в Регистратурата. Проверете там дали е дошъл той или някой на негово място.`,
        );
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Промяната не бе запазена");
    } finally {
      setSaving((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  const columns: ColumnDef<Row>[] = [
    {
      id: "code",
      header: "КОД",
      size: 96,
      accessorFn: (r) => r.p.code,
      sortingFn: (a, b) =>
        a.original.p.code.localeCompare(b.original.p.code, "bg", {
          numeric: true,
        }),
      cell: ({ row }) => (
        <span className="font-mono font-medium tabular-nums">
          {row.original.p.code}
        </span>
      ),
    },
    {
      id: "name",
      header: "ИМЕ",
      accessorFn: (r) => r.p.fullName,
      cell: ({ row }) => <UnitName row={row.original} leavingRing={leavingRing} />,
    },
    {
      id: "category",
      header: "КАТЕГОРИЯ",
      accessorFn: (r) => r.category,
      cell: ({ row }) => (
        <div className="leading-tight">
          <div>{row.original.category || "—"}</div>
          <div className="text-xs text-muted-foreground">
            {row.original.subcategory}
          </div>
        </div>
      ),
    },
    {
      id: "attended",
      header: "ПРИСТИГНАЛ",
      size: 140,
      accessorFn: (r) => r.p.attended,
      cell: ({ row }) => <UnitArrival row={row.original} />,
    },
    {
      id: "turnedIn",
      header: "ПРЕДАДЕНА РАБОТА",
      size: 180,
      accessorFn: (r) => r.p.turnedInAt !== null,
      cell: ({ row }) => {
        const { turnedInAt } = row.original.p;
        const checked = turnedInAt !== null;
        return (
          <div className="flex items-center gap-2">
            <Checkbox
              className="size-5"
              checked={checked}
              disabled={
                isSaving(row.original) ||
                !row.original.p.willAttend ||
                row.original.blocked !== null
              }
              aria-label={`${checked ? "Отбележи като непредадена" : "Отбележи като предадена"}: ${row.original.p.fullName || row.original.p.code}`}
              onCheckedChange={(value) => {
                if (value === "indeterminate") return;
                void toggle(row.original, value);
              }}
            />
            <div className="text-sm leading-tight text-muted-foreground">
              <div>{checked ? "Предадена" : "Не е предадена"}</div>
              {turnedInAt ? (
                <div
                  className="text-xs tabular-nums"
                  title={formatSofiaDateTime(turnedInAt)}
                >
                  {formatSofiaRelativeDateTime(turnedInAt)}
                </div>
              ) : null}
            </div>
          </div>
        );
      },
    },
  ];

  if (!me.isLoading && !allowed) {
    return (
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Нямате достъп</CardTitle>
          <CardDescription>
            Управлението на предадените работи изисква право scoring:turn-in, scoring:coordinator или scoring:admin.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Оценяване"
        title="Предадени работи"
        // On a phone beside the title; on a computer beside the count.
        badge={isMobile ? <LiveRefreshIndicator status={liveStatus} /> : undefined}
        description="Отбележете кои участници са предали работата си. Само предадени работи се допускат до оценяване."
        actions={
          <div className="flex items-center gap-2">
            {isMobile ? null : <LiveRefreshIndicator status={liveStatus} />}
            <span className="rounded-full bg-[color-mix(in_oklab,var(--success)_16%,transparent)] px-3 py-1 text-sm font-bold text-[var(--success)]">
              {turnedInCount} / {expectedCount} предадени
            </span>
          </div>
        }
      />

      {/* On a phone the category is a dropdown in the filters instead. */}
      {isMobile ? null : (
        <Tabs
          value={categoryId ?? ALL}
          onValueChange={(id) =>
            set({ categoryId: id === ALL ? null : id, subcategoryId: undefined })
          }
        >
          <ModuleTabsList>
            <ModuleTabsTrigger value={ALL}>Всички</ModuleTabsTrigger>
            {categoryOptions.map((c) => (
              <ModuleTabsTrigger key={c.id} value={c.id}>
                {c.name}
              </ModuleTabsTrigger>
            ))}
          </ModuleTabsList>
        </Tabs>
      )}

      <FilterBar
        search={{
          value: filters.search ?? "",
          onChange: (search) => set({ search }),
          placeholder: "Търсене по код, име…",
        }}
      >
        {isMobile ? (
          <FilterSelect
            label="Категория"
            allLabel="Всички категории"
            value={categoryId}
            onChange={(id) => set({ categoryId: id ?? null, subcategoryId: undefined })}
            options={categoryOptions.map((c) => ({ value: c.id, label: c.name }))}
          />
        ) : null}
        {subcategoryOptions.length > 0 ? (
          <FilterSelect
            label="Възрастова група"
            allLabel="Всички възрастови групи"
            value={filters.subcategoryId}
            onChange={(subcategoryId) => set({ subcategoryId })}
            options={subcategoryOptions}
          />
        ) : null}
      </FilterBar>

      {me.isLoading || eventLoading || participants.isLoading || categories.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : participants.isError ? (
        <p className="py-12 text-center text-sm text-destructive">
          Неуспешно зареждане на участниците.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <FilterChip
              active={!filters.turnedIn}
              count={inCategory.length}
              onClick={() => set({ turnedIn: undefined })}
            >
              Всички
            </FilterChip>
            <FilterChip
              active={filters.turnedIn === "no"}
              count={expectedCount - turnedInCount}
              onClick={() =>
                set({ turnedIn: filters.turnedIn === "no" ? undefined : "no" })
              }
            >
              Непредадени
            </FilterChip>
            <FilterChip
              active={filters.turnedIn === "yes"}
              count={turnedInCount}
              onClick={() =>
                set({ turnedIn: filters.turnedIn === "yes" ? undefined : "yes" })
              }
            >
              Предадени
            </FilterChip>
            <FilterChip
              active={filters.turnedIn === "unarrived"}
              count={unarrivedCount}
              onClick={() =>
                set({
                  turnedIn:
                    filters.turnedIn === "unarrived" ? undefined : "unarrived",
                })
              }
            >
              Предали, без пристигане
            </FilterChip>
            <span className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
              Показани {rows.length} от {inCategory.length}
              {hasFilters ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setFilters({ categoryId: filters.categoryId })}
                >
                  <X /> Изчисти
                </Button>
              ) : null}
            </span>
          </div>
          {isMobile ? (
            <TurnInCards
              rows={rows}
              isSaving={isSaving}
              isHighlighted={(r) => live.isHighlighted(r.p.participationId)}
              leavingRing={leavingRing}
              onToggle={(r, turnedIn) => void toggle(r, turnedIn)}
            />
          ) : (
            <OpsTable
              columns={columns}
              rows={rows}
              rowKey={(r) => r.p.participationId}
              rowTint={(r) =>
              [
                !r.p.willAttend
                  ? "bg-muted/50 text-muted-foreground opacity-60"
                  : r.p.turnedInAt !== null
                    ? "bg-success/10"
                    : "",
                live.isHighlighted(r.p.participationId) ? "live-highlight-bg" : "",
              ].join(" ")
            }
            rowOverlay={(r) =>
              live.isHighlighted(r.p.participationId) ? "live-highlight-ring" : ""
            }
              primaryColumnId="name"
              emptyLabel="Няма участници по тези филтри."
            />
          )}
        </>
      )}
    </div>
  );
}

/** No arrival recorded at the Registry. */
function NotArrivedChip() {
  return (
    <span className="inline-flex items-center rounded-full bg-destructive/15 px-2 py-0.5 text-xs font-semibold text-destructive">
      Не е пристигнал
    </span>
  );
}

/** The participant's name, or the group's name with its members. */
function UnitName({
  row,
  leavingRing,
}: {
  row: Row;
  leavingRing: (r: Row) => ReactNode;
}) {
  if (row.group) {
    return (
      <span className="block leading-tight">
        <span className="inline-flex items-center gap-1.5">
          <span className="font-medium">{row.group.name || "Група"}</span>
          {row.blocked === "member_not_coming" ? (
            <WarningHint text={NOT_COMING_IN_GROUP} />
          ) : null}
          {leavingRing(row)}
        </span>
        <span className="block text-xs font-normal text-muted-foreground">
          {row.group.members.map((m) => m.fullName || m.code).join(", ")}
        </span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      {row.p.fullName ? (
        <span className="font-medium">{row.p.fullName}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
      {row.blocked === "no_group" ? (
        <>
          <span className="inline-flex items-center rounded-full bg-[color-mix(in_oklab,var(--warning)_18%,transparent)] px-2 py-0.5 text-xs font-semibold text-[var(--warning)]">
            Без група
          </span>
          <WarningHint text={NO_GROUP_HINT} />
        </>
      ) : null}
      {leavingRing(row)}
    </span>
  );
}

/** Whether they came; for a group, whether every member did. */
function UnitArrival({ row }: { row: Row }) {
  if (row.group) {
    const notComing = row.group.members.filter((m) => !m.willAttend);
    const missing = row.group.members.filter((m) => m.willAttend && !m.attended);
    if (notComing.length === 0 && missing.length === 0) {
      return <span className="text-sm text-muted-foreground">Пристигнали</span>;
    }
    return (
      <span className="flex flex-wrap gap-1">
        {notComing.length > 0 ? (
          <NotComingChip count={notComing.length} />
        ) : null}
        {missing.length > 0 ? (
          <span className="inline-flex items-center rounded-full bg-destructive/15 px-2 py-0.5 text-xs font-semibold text-destructive">
            Не са пристигнали: {missing.length}
          </span>
        ) : null}
      </span>
    );
  }
  return row.p.attended ? (
    <span className="text-sm text-muted-foreground">Пристигнал</span>
  ) : !row.p.willAttend ? (
    <NotComingChip />
  ) : (
    <NotArrivedChip />
  );
}

/** Marked „Няма да дойде“: nothing to turn in until the mark is undone. */
function NotComingChip({ count }: { count?: number }) {
  return (
    <span
      className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground"
      title="Работата не може да се предава, докато отбелязването не се махне."
    >
      Няма да дойде{count !== undefined ? `: ${count}` : ""}
    </span>
  );
}

/** Phone: one card per participant, the toggle a full-width tap target. */
function TurnInCards({
  rows,
  isSaving,
  isHighlighted,
  leavingRing,
  onToggle,
}: {
  rows: Row[];
  isSaving: (r: Row) => boolean;
  /** Changed by another desk a moment ago. */
  isHighlighted: (r: Row) => boolean;
  /** The countdown beside the name of a row about to leave the filters. */
  leavingRing: (r: Row) => ReactNode;
  onToggle: (r: Row, turnedIn: boolean) => void;
}) {
  if (rows.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        Няма участници по тези филтри.
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {rows.map((r) => {
        const { turnedInAt, willAttend } = r.p;
        const turnedIn = turnedInAt !== null;
        const where = [r.category, r.subcategory]
          .filter(Boolean)
          .join(" · ");
        return (
          <li
            key={r.p.participationId}
            className={`space-y-3 rounded-lg border border-border bg-card p-3 ${!willAttend ? "bg-muted/50 opacity-60" : turnedIn ? "bg-success/10" : ""} ${isHighlighted(r) ? "live-highlight" : ""}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold break-words">
                  <UnitName row={r} leavingRing={leavingRing} />
                </div>
                {where ? (
                  <div className="text-xs text-muted-foreground">{where}</div>
                ) : null}
              </div>
              <span className="shrink-0 font-mono text-sm font-medium tabular-nums">
                {r.p.code}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <UnitArrival row={r} />
              {turnedInAt ? (
                <span
                  className="tabular-nums text-muted-foreground"
                  title={formatSofiaDateTime(turnedInAt)}
                >
                  Предадена {formatSofiaRelativeDateTime(turnedInAt)}
                </span>
              ) : null}
            </div>
            <Button
              type="button"
              variant={turnedIn ? "secondary" : "default"}
              className="min-h-11 w-full"
              disabled={isSaving(r) || !willAttend || r.blocked !== null}
              aria-pressed={turnedIn}
              onClick={() => onToggle(r, !turnedIn)}
            >
              {turnedIn ? (
                <>
                  <Check /> Предадена
                </>
              ) : (
                "Отбележи като предадена"
              )}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
