import { useState } from "react";
import { ChevronRight, PackageCheck, Plus, Save, Trash2, Undo2, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  useAdminEvents,
  useCategories,
} from "@/application/events";
import {
  useCopyScoringSetup,
  useCreatePhase,
  useDeletePhase,
  usePhases,
  useScoringConfigs,
  useSetCategoryCriteria,
  useSetCategoryGrouping,
  useSetCurrentPhase,
  useUpdatePhase,
  useUpsertScoringConfig,
} from "@/application/scoringAdmin";
import type {
  CategoryDto,
  CategoryGroupingInput,
  EventScoringConfigDto,
  PhaseDto,
  ScoreCriterion,
} from "@/core/entities";
import { fromDateTimeLocal, toDateTimeLocal } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import {
  IMPORT_AUTOMATIC_POINTS_TITLE,
  ImportScoresDialog,
} from "@/ui/components/admin/ImportScoresDialog";
import {
  TURN_IN_CATEGORY_TITLE,
  TurnInCategoryDialog,
} from "@/ui/components/admin/TurnInCategoryDialog";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import { Input } from "@/ui/components/ui/input";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
import { runSaves, type SaveTask } from "@/ui/lib/runSaves";

const errMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Възникна неочаквана грешка";
const ALL_PHASES = "__all_phases__";

export function SetupPage() {
  const { eventId, event, isLoading } = useScopedEvent();
  // Unsaved changes belong to one event: switching event starts afresh.
  return (
    <SetupForm
      key={eventId}
      eventId={eventId}
      currentPhaseId={event?.currentPhaseId ?? null}
      eventLoading={isLoading}
    />
  );
}

/**
 * All the page's settings are edited as drafts and saved by the one button at
 * the bottom. A draft is compared with what is saved, so a change undone by hand
 * no longer counts, and one that was refused stays for another try. Adding or
 * deleting a phase, copying and importing are actions, done at once.
 */
function SetupForm({
  eventId,
  currentPhaseId,
  eventLoading,
}: {
  eventId: string;
  currentPhaseId: string | null;
  eventLoading: boolean;
}) {
  const categories = useCategories(eventId || undefined);
  const configs = useScoringConfigs(eventId || undefined);
  const phases = usePhases(eventId || undefined);
  const upsert = useUpsertScoringConfig(eventId);
  const setCriteria = useSetCategoryCriteria(eventId);
  const setGrouping = useSetCategoryGrouping(eventId);
  const setCurrentPhase = useSetCurrentPhase(eventId);
  const updatePhase = useUpdatePhase(eventId);
  const [importOpen, setImportOpen] = useState(false);
  const [turnInOpen, setTurnInOpen] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, CategoryDraft>>({});
  const [openRows, setOpenRows] = useState<ReadonlySet<string>>(() => new Set());
  /** `undefined`: left as saved; `null`: „Без етап“. */
  const [phaseChoice, setPhaseChoice] = useState<string | null | undefined>();
  const [topNOnlyDraft, setTopNOnlyDraft] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  const phaseList = phases.data ?? [];
  const rows = (categories.data ?? []).map((category) => {
    const config = (configs.data ?? []).find(
      (cfg) => cfg.categoryId === category.id && cfg.subcategoryId === null,
    );
    const saved = () => toCategoryDraft(category, config);
    const draft = drafts[category.id] ?? saved();
    return {
      category,
      saved,
      draft,
      changes: categoryChanges(category, config, draft),
    };
  });
  const changedRows = rows.filter((r) => r.changes.dirty);
  const changedPhases = phaseList.filter(
    (p) => p.id in topNOnlyDraft && topNOnlyDraft[p.id] !== p.topNOnly,
  );
  // A chosen phase that has since been deleted is no longer a choice.
  const chosenPhase =
    phaseChoice === undefined ||
    (phaseChoice !== null && !phaseList.some((p) => p.id === phaseChoice))
      ? currentPhaseId
      : phaseChoice;
  const currentPhaseChanged = chosenPhase !== currentPhaseId;
  const changeCount =
    changedRows.length + changedPhases.length + (currentPhaseChanged ? 1 : 0);

  const toggleRow = (id: string, open: boolean) =>
    setOpenRows((prev) => {
      const next = new Set(prev);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });
  const dropDraft = (id: string) =>
    setDrafts(({ [id]: _dropped, ...rest }) => rest);

  const onSave = async () => {
    const invalid = changedRows.filter((r) => r.changes.problem);
    if (invalid.length > 0) {
      for (const r of invalid) toggleRow(r.category.id, true);
      toast.error(`„${invalid[0]!.category.name}“: ${invalid[0]!.changes.problem}`);
      return;
    }
    const tasks: SaveTask[] = [
      ...changedPhases.map((phase) => ({
        label: `Етап „${phase.name}“`,
        run: () =>
          updatePhase.mutateAsync({
            id: phase.id,
            input: { topNOnly: topNOnlyDraft[phase.id]! },
          }),
      })),
      ...changedRows.map(({ category, changes }) => ({
        label: `„${category.name}“`,
        run: async () => {
          if (changes.groupingDirty) {
            await setGrouping.mutateAsync({
              categoryId: category.id,
              input: changes.grouping,
            });
          }
          if (changes.configDirty) {
            await upsert.mutateAsync({
              categoryId: category.id,
              subcategoryId: null,
              ...changes.config,
            });
          }
          if (changes.criteriaDirty) {
            await setCriteria.mutateAsync({
              categoryId: category.id,
              criteria: changes.criteria,
            });
          }
          dropDraft(category.id);
        },
      })),
      // Last: it locks the other phases' criteria for the jury.
      ...(currentPhaseChanged
        ? [
            {
              label: "Текущ етап",
              run: async () => {
                await setCurrentPhase.mutateAsync(chosenPhase);
                setPhaseChoice(undefined);
              },
            },
          ]
        : []),
    ];
    setSaving(true);
    const failures = await runSaves(tasks);
    setSaving(false);
    if (failures.length === 0) {
      toast.success("Промените са запазени");
    } else {
      toast.error("Част от промените не са запазени", {
        description: failures
          .map((f) => `${f.label}: ${errMessage(f.error)}`)
          .join(" "),
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Оценяване"
        title="Настройка"
        description="Настройте оценяването за всяка категория: параметри, етапи и критерии."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="gap-2"
              onClick={() => setImportOpen(true)}
            >
              <Upload className="size-4" /> {IMPORT_AUTOMATIC_POINTS_TITLE}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="gap-2"
              onClick={() => setTurnInOpen(true)}
            >
              <PackageCheck className="size-4" /> {TURN_IN_CATEGORY_TITLE}
            </Button>
          </div>
        }
      />

      <TurnInCategoryDialog
        open={turnInOpen}
        onOpenChange={setTurnInOpen}
        eventId={eventId}
        categories={categories.data ?? []}
      />

      <ImportScoresDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        eventId={eventId}
        categories={categories.data ?? []}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Настройки на категориите</CardTitle>
          <CardDescription>
            „Оценители на участник“ е колко членове на журито оценяват всеки
            участник. След като толкова приключат оценяването му, участникът се
            заключва за останалите. 0 означава без ограничение. Разгънете
            категорията, за да редактирате критериите ѝ.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {categories.isLoading || configs.isLoading ? (
            <Skeleton className="m-6 h-24" />
          ) : rows.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-muted-foreground">
              Все още няма категории в това събитие.
            </p>
          ) : (
            <div className="divide-y">
              <div
                className={cn(
                  ROW_GRID,
                  "px-6 py-2 text-xs font-medium text-muted-foreground",
                )}
              >
                <span />
                <span>Категория</span>
                <span className="text-right">Оценители на участник</span>
                <span className="text-right">Топ класирани</span>
                <span />
              </div>
              {rows.map(({ category, saved, draft, changes }) => (
                <CategoryConfigRow
                  key={category.id}
                  category={category}
                  phases={phaseList}
                  draft={draft}
                  changes={changes}
                  open={openRows.has(category.id)}
                  onOpenChange={(open) => toggleRow(category.id, open)}
                  onChange={(update) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [category.id]: update(prev[category.id] ?? saved()),
                    }))
                  }
                  onReset={() => dropDraft(category.id)}
                  disabled={saving}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <CurrentPhaseCard
        phases={phaseList}
        value={chosenPhase}
        onChange={setPhaseChoice}
        loading={eventLoading || phases.isLoading}
        disabled={!eventId || saving}
      />
      <PhasesCard
        eventId={eventId}
        topNOnly={topNOnlyDraft}
        onTopNOnlyChange={(id, value) =>
          setTopNOnlyDraft((prev) => ({ ...prev, [id]: value }))
        }
        disabled={saving}
      />
      <CopyCard eventId={eventId} onCopied={() => setDrafts({})} />

      <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 rounded-lg border bg-card px-4 py-3 shadow-sm">
        <span className="text-sm text-muted-foreground">
          {changeCount > 0
            ? `Незапазени промени: ${changeCount}`
            : "Няма незапазени промени"}
        </span>
        <Button
          type="button"
          disabled={changeCount === 0 || saving}
          onClick={() => void onSave()}
        >
          <Save className="size-4" />
          {saving ? "Запазване…" : "Запази"}
        </Button>
      </div>
    </div>
  );
}

// ---- Copy the setup of another event ----

function CopyCard({
  eventId,
  onCopied,
}: {
  eventId: string;
  /** The copy replaces what the unsaved changes were made on. */
  onCopied: () => void;
}) {
  const events = useAdminEvents();
  const copy = useCopyScoringSetup(eventId);
  const [sourceId, setSourceId] = useState("");
  const [confirming, setConfirming] = useState(false);
  const others = (events.data ?? []).filter((e) => e.id !== eventId);
  const sourceName = others.find((e) => e.id === sourceId)?.name;

  const onCopy = () =>
    copy.mutate(sourceId, {
      onSuccess: (copied) => {
        setConfirming(false);
        onCopied();
        const skippedNotes = [
          copied.skippedCategories.length
            ? `Пропуснати категории без съвпадение: ${copied.skippedCategories.join(", ")}`
            : "",
          copied.skippedRequirements.length
            ? `Не е пренесено изискването за участие в друга категория за: ${copied.skippedRequirements.join(", ")}`
            : "",
        ].filter(Boolean);
        toast.success(
          `Копирани: ${copied.phases} етапа, ${copied.criteria} критерия, ${copied.configs} настройки`,
          skippedNotes.length ? { description: skippedNotes.join(". ") } : undefined,
        );
      },
      onError: (e) => {
        setConfirming(false);
        toast.error(errMessage(e));
      },
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Копиране от друго събитие</CardTitle>
        <CardDescription>
          Копира етапите, критериите и настройките на категориите от избраното
          събитие. Категориите се свързват по име, а критериите им тук се
          заменят. Възможно е, докато в това събитие няма въведени оценки.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        <Select value={sourceId || undefined} onValueChange={setSourceId}>
          <SelectTrigger className="w-full max-w-sm">
            <SelectValue placeholder="Изберете събитие" />
          </SelectTrigger>
          <SelectContent>
            {others.map((e) => (
              <SelectItem key={e.id} value={e.id}>
                {e.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="outline"
          disabled={!sourceId || !eventId || copy.isPending}
          onClick={() => setConfirming(true)}
        >
          Копирай
        </Button>
      </CardContent>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Копиране от „${sourceName ?? ""}“?`}
        description="Критериите и настройките на съвпадащите категории ще бъдат заменени с тези от избраното събитие. Незапазените промени в категориите се губят."
        confirmLabel="Копирай"
        loading={copy.isPending}
        onConfirm={onCopy}
      />
    </Card>
  );
}

// ---- Current scoring phase ----

function CurrentPhaseCard({
  phases,
  value,
  onChange,
  loading,
  disabled,
}: {
  phases: PhaseDto[];
  value: string | null;
  onChange: (phaseId: string | null) => void;
  loading: boolean;
  disabled: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Текущ етап на оценяване</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {loading ? (
          <Skeleton className="h-9 w-72" />
        ) : (
          <Select
            value={value ?? ALL_PHASES}
            onValueChange={(next) => onChange(next === ALL_PHASES ? null : next)}
            disabled={disabled}
          >
            <SelectTrigger className="w-full max-w-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_PHASES}>Без етап</SelectItem>
              {phases.map((phase) => (
                <SelectItem key={phase.id} value={phase.id}>
                  {phase.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <p className="text-sm text-muted-foreground">
          „Без етап“ оставя настройката празна. Избраният етап се пази като
          текущ за състезанието.
        </p>
      </CardContent>
    </Card>
  );
}

// ---- Per-category settings and criteria ----

const ROW_GRID =
  "grid grid-cols-[1.75rem_minmax(0,1fr)_8rem_7rem_2rem] items-center gap-3";

interface ConfigDraft {
  /** Still stored, no longer shown: jury values take any one decimal. */
  pointStep: string;
  maxExaminers: string;
  topN: string;
}

interface CriterionDraft {
  /** Stable React key: the position when loaded, negative for a new one. */
  key: number;
  label: string;
  maxPoints: string;
  computed: boolean;
  phaseId: string | null;
}

let newCriterionKey = 0;

function toConfigDraft(config: EventScoringConfigDto | undefined): ConfigDraft {
  return {
    pointStep: String(config?.pointStep ?? 0.5),
    maxExaminers: String(config?.maxExaminers ?? 2),
    topN: config?.topN != null ? String(config.topN) : "",
  };
}

function toCriteriaDraft(criteria: ScoreCriterion[]): CriterionDraft[] {
  return criteria.map((c, index) => ({
    key: index,
    label: c.label,
    maxPoints: String(c.maxPoints),
    computed: c.computed,
    phaseId: c.phaseId,
  }));
}

function parseConfig(draft: ConfigDraft) {
  return {
    pointStep: Number(draft.pointStep),
    maxExaminers: Number(draft.maxExaminers),
    topN: draft.topN.trim() === "" ? null : Number(draft.topN),
  };
}

function parseCriteria(draft: CriterionDraft[]): ScoreCriterion[] {
  return draft.map((c) => ({
    label: c.label.trim(),
    maxPoints: Number(c.maxPoints),
    computed: c.computed,
    phaseId: c.phaseId,
  }));
}

interface GroupingDraft {
  isGroup: boolean;
  maxGroupSize: string;
  /** A `datetime-local` value. */
  deadline: string;
}

function toGroupingDraft(category: CategoryDto): GroupingDraft {
  return {
    isGroup: category.isGroup ?? false,
    maxGroupSize: category.maxGroupSize != null ? String(category.maxGroupSize) : "",
    deadline: toDateTimeLocal(category.groupFormingDeadline),
  };
}

function parseGrouping(draft: GroupingDraft): CategoryGroupingInput {
  return {
    isGroup: draft.isGroup,
    maxGroupSize:
      draft.maxGroupSize.trim() === "" ? null : Number(draft.maxGroupSize),
    groupFormingDeadline: fromDateTimeLocal(draft.deadline) ?? null,
  };
}

/** Why the group settings can't be saved, or null. */
function groupingProblem(grouping: CategoryGroupingInput): string | null {
  const max = grouping.maxGroupSize;
  if (max !== null && (!Number.isInteger(max) || max < 2)) {
    return "Най-много членове трябва да е цяло число поне 2.";
  }
  return null;
}

const KIND_INDIVIDUAL = "individual";
const KIND_GROUP = "group";

function sameJson(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Why the criteria can't be saved, or null. */
function criteriaProblem(criteria: ScoreCriterion[]): string | null {
  if (criteria.some((c) => !c.label)) return "Всеки критерий трябва да има име.";
  if (
    new Set(criteria.map((c) => `${c.phaseId ?? ""}\u0000${c.label}`)).size !==
    criteria.length
  ) {
    return "Имената на критериите трябва да са различни в рамките на един етап.";
  }
  if (criteria.some((c) => !Number.isFinite(c.maxPoints) || c.maxPoints < 0)) {
    return "Максималните точки трябва да са число ≥ 0.";
  }
  return null;
}

interface CategoryDraft {
  config: ConfigDraft;
  grouping: GroupingDraft;
  criteria: CriterionDraft[];
}

function toCategoryDraft(
  category: CategoryDto,
  config: EventScoringConfigDto | undefined,
): CategoryDraft {
  return {
    config: toConfigDraft(config),
    grouping: toGroupingDraft(category),
    criteria: toCriteriaDraft(category.criteria ?? []),
  };
}

/** What a category's draft would save, and whether it may. */
function categoryChanges(
  category: CategoryDto,
  config: EventScoringConfigDto | undefined,
  draft: CategoryDraft,
) {
  const saved = toCategoryDraft(category, config);
  const parsedConfig = parseConfig(draft.config);
  const grouping = parseGrouping(draft.grouping);
  const criteria = parseCriteria(draft.criteria);
  const configDirty = !sameJson(parseConfig(saved.config), parsedConfig);
  const groupingDirty = !sameJson(parseGrouping(saved.grouping), grouping);
  const criteriaDirty = !sameJson(parseCriteria(saved.criteria), criteria);
  return {
    config: parsedConfig,
    grouping,
    criteria,
    configDirty,
    groupingDirty,
    criteriaDirty,
    dirty: configDirty || groupingDirty || criteriaDirty,
    problem:
      (criteriaDirty ? criteriaProblem(criteria) : null) ??
      (groupingDirty ? groupingProblem(grouping) : null),
  };
}

function CategoryConfigRow({
  category,
  phases,
  draft,
  changes,
  open,
  onOpenChange,
  onChange,
  onReset,
  disabled,
}: {
  category: CategoryDto;
  phases: PhaseDto[];
  draft: CategoryDraft;
  changes: ReturnType<typeof categoryChanges>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (update: (draft: CategoryDraft) => CategoryDraft) => void;
  onReset: () => void;
  disabled: boolean;
}) {
  const { config: configDraft, grouping: groupingDraft, criteria: criteriaDraft } = draft;
  const draftCriteria = changes.criteria;
  const { dirty, problem } = changes;
  const totalPoints = draftCriteria.reduce(
    (sum, c) => sum + (Number.isFinite(c.maxPoints) ? c.maxPoints : 0),
    0,
  );

  const patchConfig = (patch: Partial<ConfigDraft>) =>
    onChange((d) => ({ ...d, config: { ...d.config, ...patch } }));
  const patchGrouping = (patch: Partial<GroupingDraft>) =>
    onChange((d) => ({ ...d, grouping: { ...d.grouping, ...patch } }));
  const updateCriteria = (update: (list: CriterionDraft[]) => CriterionDraft[]) =>
    onChange((d) => ({ ...d, criteria: update(d.criteria) }));
  const patchCriterion = (key: number, patch: Partial<CriterionDraft>) =>
    updateCriteria((list) =>
      list.map((c) => (c.key === key ? { ...c, ...patch } : c)),
    );

  return (
    <div
      className={cn(
        dirty &&
          "bg-[color-mix(in_oklab,var(--warning)_8%,transparent)]",
      )}
    >
      <div className={cn(ROW_GRID, "px-6 py-3")}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7"
          aria-expanded={open}
          aria-label={open ? "Скрий критериите" : "Покажи критериите"}
          onClick={() => onOpenChange(!open)}
        >
          <ChevronRight
            className={cn("size-4 transition-transform", open && "rotate-90")}
          />
        </Button>
        <button
          type="button"
          className="flex min-w-0 items-center gap-2 text-left"
          onClick={() => onOpenChange(!open)}
        >
          <span className="truncate font-medium">{category.name}</span>
          {groupingDraft.isGroup ? (
            <Badge variant="outline" className="shrink-0">
              Групова
            </Badge>
          ) : null}
          {/* Right-aligned, next to the first settings column. */}
          <Badge
            className={cn(
              "ml-auto shrink-0",
              draftCriteria.length
                ? "bg-secondary tabular-nums text-secondary-foreground"
                : "bg-muted text-muted-foreground",
            )}
          >
            {draftCriteria.length
              ? `${draftCriteria.length} ${draftCriteria.length === 1 ? "критерий" : "критерия"} · ${totalPoints} т.`
              : "без критерии"}
          </Badge>
        </button>
        <Input
          type="number"
          min="0"
          aria-label="Оценители на участник"
          className="text-right tabular-nums"
          value={configDraft.maxExaminers}
          onChange={(e) => patchConfig({ maxExaminers: e.target.value })}
        />
        <Input
          type="number"
          min="1"
          placeholder="—"
          aria-label="Топ класирани"
          className="text-right tabular-nums"
          value={configDraft.topN}
          onChange={(e) => patchConfig({ topN: e.target.value })}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          title="Отмени незапазените промени"
          aria-label="Отмени незапазените промени"
          disabled={!dirty || disabled}
          onClick={onReset}
        >
          <Undo2 className="size-4" />
        </Button>
      </div>

      {open ? (
        <div className="space-y-2 px-6 pb-4 pl-[4.25rem]">
          <div className="flex flex-wrap items-end gap-3 rounded-md border bg-muted/30 p-3">
            <label className="space-y-1 text-xs font-medium text-muted-foreground">
              <span>Състав</span>
              <Select
                value={groupingDraft.isGroup ? KIND_GROUP : KIND_INDIVIDUAL}
                onValueChange={(value) =>
                  patchGrouping({ isGroup: value === KIND_GROUP })
                }
              >
                <SelectTrigger aria-label="Състав" className="w-44 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={KIND_INDIVIDUAL}>Индивидуална</SelectItem>
                  <SelectItem value={KIND_GROUP}>Групова</SelectItem>
                </SelectContent>
              </Select>
            </label>
            {groupingDraft.isGroup ? (
              <>
                <label className="space-y-1 text-xs font-medium text-muted-foreground">
                  <span>Най-много членове</span>
                  <Input
                    type="number"
                    min="2"
                    placeholder="без ограничение"
                    aria-label="Най-много членове в група"
                    className="w-40 bg-card text-right tabular-nums"
                    value={groupingDraft.maxGroupSize}
                    onChange={(e) => patchGrouping({ maxGroupSize: e.target.value })}
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-muted-foreground">
                  <span>Групите се променят до</span>
                  <Input
                    type="datetime-local"
                    aria-label="Групите се променят до"
                    className="w-56 bg-card"
                    value={groupingDraft.deadline}
                    onChange={(e) => patchGrouping({ deadline: e.target.value })}
                  />
                </label>
              </>
            ) : null}
            <p className="basis-full text-xs text-muted-foreground">
              {groupingDraft.isGroup
                ? "Всяка група предава и се оценява като едно: всеки член на журито я оценява веднъж и всички членове получават тези оценки. До крайния срок групите се съставят и променят от Админ оценяване и Координатор, след него — само от Админ оценяване. Видът на категорията не може да се смени, след като в нея има предадена работа."
                : "Всеки участник предава и се оценява поотделно. Видът на категорията не може да се смени, след като в нея има предадена работа."}
            </p>
          </div>
          {criteriaDraft.length === 0 ? (
            <p className="rounded-md border border-dashed py-4 text-center text-sm text-muted-foreground">
              Категорията не се оценява. Добавете критерии, за да я оценявате.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-[minmax(0,1fr)_10rem_7rem_6rem_2rem] items-center gap-2 text-xs font-medium text-muted-foreground">
                <span>Критерий</span>
                <span>Етап</span>
                <span className="text-right">Макс. точки</span>
                <span>Автоматично</span>
                <span />
              </div>
              {criteriaDraft.map((c) => (
                <div
                  key={c.key}
                  className="grid grid-cols-[minmax(0,1fr)_10rem_7rem_6rem_2rem] items-center gap-2"
                >
                  <Input
                    placeholder="Коректност"
                    aria-label="Име на критерия"
                    value={c.label}
                    onChange={(e) => patchCriterion(c.key, { label: e.target.value })}
                  />
                  <Select
                    value={c.phaseId ?? ALL_PHASES}
                    onValueChange={(value) =>
                      patchCriterion(c.key, {
                        phaseId: value === ALL_PHASES ? null : value,
                      })
                    }
                  >
                    <SelectTrigger aria-label="Етап на критерия" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_PHASES}>Всички етапи</SelectItem>
                      {phases.map((phase) => (
                        <SelectItem key={phase.id} value={phase.id}>
                          {phase.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    min="0"
                    aria-label="Макс. точки"
                    title="Най-високата допустима оценка за този критерий"
                    className="text-right tabular-nums"
                    value={c.maxPoints}
                    onChange={(e) =>
                      patchCriterion(c.key, { maxPoints: e.target.value })
                    }
                  />
                  <label
                    className="flex justify-start"
                    title="Автоматично оценяване (без оценка от журито)"
                  >
                    <Checkbox
                      checked={c.computed}
                      onCheckedChange={(checked) =>
                        patchCriterion(c.key, { computed: checked === true })
                      }
                    />
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={`Премахни „${c.label || "критерия"}“`}
                    onClick={() =>
                      updateCriteria((list) => list.filter((x) => x.key !== c.key))
                    }
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                updateCriteria((list) => [
                  ...list,
                  {
                    key: --newCriterionKey,
                    label: "",
                    maxPoints: "0",
                    computed: false,
                    phaseId: null,
                  },
                ])
              }
            >
              <Plus className="size-4" /> Добави критерий
            </Button>
            {problem ? (
              <p className="text-sm text-destructive">{problem}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Автоматичните критерии се оценяват от системата, а останалите — от
                журито. Критерий с етап се оценява само в този етап. Точките на
                критерий с въведени оценки не могат да се променят.
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ---- Phases ----

function PhasesCard({
  eventId,
  topNOnly: topNOnlyDraft,
  onTopNOnlyChange,
  disabled,
}: {
  eventId: string;
  /** Unsaved „Само Top-N“ marks, by phase. */
  topNOnly: Record<string, boolean>;
  onTopNOnlyChange: (phaseId: string, value: boolean) => void;
  disabled: boolean;
}) {
  const phases = usePhases(eventId || undefined);
  const create = useCreatePhase(eventId);
  const del = useDeletePhase(eventId);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [topNOnly, setTopNOnly] = useState(false);

  const onAdd = () => {
    create.mutate(
      { name, slug, order: (phases.data?.length ?? 0) + 1, topNOnly },
      {
        onSuccess: () => {
          toast.success("Етапът е добавен");
          setName("");
          setSlug("");
          setTopNOnly(false);
        },
        onError: (e) => toast.error(errMessage(e)),
      },
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Етапи</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <Input
            placeholder="Име (напр. Основен етап)"
            className="w-48"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            placeholder="Кратко име за адреса (напр. osnovna-faza)"
            className="w-[22rem] max-w-full"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          />
          <label className="flex h-9 items-center gap-2 text-sm">
            <Checkbox
              checked={topNOnly}
              onCheckedChange={(checked) => setTopNOnly(checked === true)}
            />
            Само Top-N
          </label>
          <Button onClick={onAdd} disabled={!eventId || !name || !slug || create.isPending}>
            Добави етап
          </Button>
        </div>

        {phases.isLoading ? (
          <Skeleton className="h-16" />
        ) : (phases.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Няма етапи. Критериите без етап се групират в „без етап“.
          </p>
        ) : (
          <ul className="divide-y rounded-md border">
            {phases.data!.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-4 px-4 py-2"
              >
                <span className="flex items-center gap-2 text-sm">
                  <span className="font-medium">{p.name}</span>
                  <span className="text-muted-foreground">{p.slug}</span>
                </span>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={topNOnlyDraft[p.id] ?? p.topNOnly}
                      disabled={disabled}
                      onCheckedChange={(checked) =>
                        onTopNOnlyChange(p.id, checked === true)
                      }
                    />
                    Само Top-N
                  </label>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={del.isPending ? "Изтриване на етап" : "Изтрий етапа"}
                    disabled={del.isPending}
                    onClick={() =>
                      del.mutate(p.id, {
                        onError: (e) => toast.error(errMessage(e)),
                      })
                    }
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
