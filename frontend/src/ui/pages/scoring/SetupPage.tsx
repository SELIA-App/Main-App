import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  useAdminEvents,
  useCategories,
  useUpdateEvent,
} from "@/application/events";
import {
  useCopyScoringSetup,
  useCreatePhase,
  useDeletePhase,
  usePhases,
  useScoringConfigs,
  useUpdatePhase,
  useUpsertScoringConfig,
} from "@/application/scoringAdmin";
import type { CategoryDto, EventScoringConfigDto } from "@/core/entities";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { ImportScoresDialog } from "@/ui/components/admin/ImportScoresDialog";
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

const errMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Възникна неочаквана грешка";
const ALL_PHASES = "__all_phases__";

export function SetupPage() {
  const { eventId, event, isLoading: eventLoading } = useScopedEvent();
  const categories = useCategories(eventId || undefined);
  const scored = (categories.data ?? []).filter((c) => c.criteria?.length);
  const [importOpen, setImportOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Оценяване"
        title="Настройка"
        description="Настройте оценяването за всяка категория: параметри, етапи и критерии."
        actions={
          <Button
            type="button"
            variant="outline"
            className="gap-2"
            onClick={() => setImportOpen(true)}
          >
            <Upload className="size-4" /> Import Scores
          </Button>
        }
      />

      <ImportScoresDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        eventId={eventId}
        categories={categories.data ?? []}
      />

      <ConfigCard
        eventId={eventId}
        scored={scored}
        loading={categories.isLoading}
      />
      <CurrentPhaseCard
        eventId={eventId}
        currentPhaseId={event?.currentPhaseId ?? null}
        loading={eventLoading}
      />
      <PhasesCard eventId={eventId} />
      <CopyCard eventId={eventId} />
      <CriteriaSummaryCard scored={scored} loading={categories.isLoading} />
    </div>
  );
}

// ---- Copy the setup of another event ----

function CopyCard({ eventId }: { eventId: string }) {
  const events = useAdminEvents();
  const copy = useCopyScoringSetup(eventId);
  const [sourceId, setSourceId] = useState("");
  const others = (events.data ?? []).filter((e) => e.id !== eventId);

  const onCopy = () =>
    copy.mutate(sourceId, {
      onSuccess: (copied) =>
        toast.success(
          `Копирани: ${copied.phases} етапа, ${copied.criteria} критерия, ${copied.configs} настройки`,
        ),
      onError: (e) => toast.error(errMessage(e)),
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Копиране от друго събитие</CardTitle>
        <CardDescription>
          Копира етапите, критериите и настройките на категориите на избраното
          събитие в това.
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
          onClick={onCopy}
        >
          Копирай
        </Button>
      </CardContent>
    </Card>
  );
}

// ---- Current scoring phase ----

function CurrentPhaseCard({
  eventId,
  currentPhaseId,
  loading,
}: {
  eventId: string;
  currentPhaseId: string | null;
  loading: boolean;
}) {
  const phases = usePhases(eventId || undefined);
  const updateEvent = useUpdateEvent();

  const onChange = (value: string) => {
    updateEvent.mutate(
      {
        id: eventId,
        input: {
          currentPhaseId: value === ALL_PHASES ? null : value,
        },
      },
      {
        onSuccess: () => toast.success("Текущият етап е запазен"),
        onError: (e) => toast.error(errMessage(e)),
      },
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Текущ етап на оценяване</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {loading || phases.isLoading ? (
          <Skeleton className="h-9 w-72" />
        ) : (
          <Select
            value={currentPhaseId ?? ALL_PHASES}
            onValueChange={onChange}
            disabled={!eventId || updateEvent.isPending}
          >
            <SelectTrigger className="w-full max-w-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_PHASES}>Без етап</SelectItem>
              {(phases.data ?? []).map((phase) => (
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

// ---- Per-category settings (pointStep / maxExaminers / topN) ----

function ConfigCard({
  eventId,
  scored,
  loading,
}: {
  eventId: string;
  scored: CategoryDto[];
  loading: boolean;
}) {
  const configs = useScoringConfigs(eventId || undefined);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Настройки на категориите</CardTitle>
        <CardDescription>
          „Оценители на участник“ е колко членове на журито оценяват всеки
          участник. След като толкова приключат оценяването му, участникът се
          заключва за останалите. 0 означава без ограничение.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {loading || configs.isLoading ? (
          <Skeleton className="m-6 h-24" />
        ) : scored.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-muted-foreground">
            Все още няма категории с оценяване в това събитие.
          </p>
        ) : (
          <div className="divide-y">
            <div className="grid grid-cols-[1fr_8rem_9rem_8rem_4rem] items-center gap-4 px-6 py-2 text-xs font-medium text-muted-foreground">
              <span>Категория</span>
              <span className="text-right">Стъпка на оценката</span>
              <span className="text-right">Оценители на участник</span>
              <span className="text-right">Топ класирани</span>
              <span />
            </div>
            {scored.map((c) => (
              <CategoryConfigRow
                key={c.id}
                eventId={eventId}
                category={c}
                config={(configs.data ?? []).find(
                  (cfg) =>
                    cfg.categoryId === c.id && cfg.subcategoryId === null,
                )}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CategoryConfigRow({
  eventId,
  category,
  config,
}: {
  eventId: string;
  category: CategoryDto;
  config: EventScoringConfigDto | undefined;
}) {
  const upsert = useUpsertScoringConfig(eventId);
  const [pointStep, setPointStep] = useState(String(config?.pointStep ?? 0.5));
  const [maxExaminers, setMaxExaminers] = useState(
    String(config?.maxExaminers ?? 2),
  );
  const [topN, setTopN] = useState(
    config?.topN != null ? String(config.topN) : "",
  );

  const onSave = () => {
    upsert.mutate(
      {
        categoryId: category.id,
        subcategoryId: null,
        pointStep: Number(pointStep),
        maxExaminers: Number(maxExaminers),
        topN: topN.trim() === "" ? null : Number(topN),
      },
      {
        onSuccess: () => toast.success(`Настройките за „${category.name}“ са запазени`),
        onError: (e) => toast.error(errMessage(e)),
      },
    );
  };

  return (
    <div className="grid grid-cols-[1fr_8rem_9rem_8rem_4rem] items-center gap-4 px-6 py-3">
      <span className="font-medium">{category.name}</span>
      <Input
        type="number"
        step="0.1"
        min="0"
        className="text-right tabular-nums"
        value={pointStep}
        onChange={(e) => setPointStep(e.target.value)}
      />
      <Input
        type="number"
        min="0"
        className="text-right tabular-nums"
        value={maxExaminers}
        onChange={(e) => setMaxExaminers(e.target.value)}
      />
      <Input
        type="number"
        min="1"
        placeholder="—"
        className="text-right tabular-nums"
        value={topN}
        onChange={(e) => setTopN(e.target.value)}
      />
      <Button size="sm" onClick={onSave} disabled={upsert.isPending}>
        Запази
      </Button>
    </div>
  );
}

// ---- Phases ----

function PhasesCard({ eventId }: { eventId: string }) {
  const phases = usePhases(eventId || undefined);
  const create = useCreatePhase(eventId);
  const del = useDeletePhase(eventId);
  const update = useUpdatePhase(eventId);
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
            className="w-48"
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
          <Button onClick={onAdd} disabled={!name || !slug || create.isPending}>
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
                      checked={p.topNOnly}
                      disabled={update.isPending}
                      onCheckedChange={(checked) =>
                        update.mutate(
                          { id: p.id, input: { topNOnly: checked === true } },
                          { onError: (e) => toast.error(errMessage(e)) },
                        )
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

// ---- Read-only criteria summary (edited via the category) ----

function CriteriaSummaryCard({
  scored,
  loading,
}: {
  scored: CategoryDto[];
  loading: boolean;
}) {
  if (loading) return <Skeleton className="h-40 w-full" />;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Критерии</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Критериите се редактират за всяка категория в{" "}
          <Link to="/system/event-types" className="text-primary hover:underline">
            Типове събития
          </Link>
          .
        </p>
        {scored.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Все още няма категории с оценяване в това събитие.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {scored.map((c) => (
              <div key={c.id} className="rounded-md border p-4">
                <div className="mb-2 font-medium">{c.name}</div>
                <ul className="divide-y text-sm">
                  {(c.criteria ?? []).map((crit, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between py-2"
                    >
                      <span className="flex items-center gap-2">
                        {crit.label}
                        <Badge
                          className={
                            crit.computed
                              ? "bg-brand-blue"
                              : "bg-secondary text-secondary-foreground"
                          }
                        >
                          {crit.computed ? "автоматично" : "жури"}
                        </Badge>
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        до {crit.maxPoints} т.
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
