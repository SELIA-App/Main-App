import { useState } from "react";
import { Columns3, Maximize2, Minimize2 } from "lucide-react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  canViewScoringBoard,
  canWatchAllScoring,
  useMe,
} from "@/application/me";
import {
  useMarkTurnedIn,
  useScoringBoard,
  useScoringBoardLiveChanges,
  useScoringOverview,
} from "@/application/scoring";
import type {
  ScoringBoardParticipant,
  ScoringBoardScope,
  ScoringOverview,
} from "@/core/entities";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { ScoreParticipantSheet } from "@/ui/components/admin/ScoreParticipantSheet";
import {
  CorrectJurorScoresSheet,
  type JurorCorrectionTarget,
} from "@/ui/components/scoring/CorrectJurorScoresSheet";
import { ScoringActivityFeed } from "@/ui/components/scoring/ScoringActivityFeed";
import { ScoringBoardTable, UNKNOWN_JUROR } from "@/ui/components/scoring/ScoringBoardTable";
import { LiveRefreshIndicator } from "@/ui/components/LiveRefreshIndicator";
import { Button } from "@/ui/components/ui/button";
import { PageTitle } from "@/ui/components/ui/typography";
import { useLiveHighlight } from "@/ui/hooks/useLiveHighlight";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/ui/components/ui/alert-dialog";
import { Card, CardContent } from "@/ui/components/ui/card";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { ModuleTabsList, ModuleTabsTrigger } from "@/ui/components/admin/ModuleTabs";
import { Tabs } from "@/ui/components/ui/tabs";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
import {
  defaultSortDirection,
  participantLabel,
  type ScoringSearch,
} from "@/ui/lib/scoringBoard";

const scopeKey = (scope: ScoringBoardScope) =>
  `${scope.categoryId}:${scope.subcategoryId ?? ""}`;

const scopeLabel = (scope: ScoringBoardScope) =>
  [scope.categoryName, scope.subcategoryName].filter(Boolean).join(" · ");

const dateTime = new Intl.DateTimeFormat("bg-BG", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const formatDate = (iso: string | null) =>
  iso ? dateTime.format(new Date(iso)) : "неизвестна дата";

/** Why jurors cannot score right now, in words. */
function windowReason(overview: ScoringOverview): string {
  const event = overview.event;
  const name = `„${event.name}“ (${event.shortName})`;
  if (overview.window === "not_started") {
    return `${name} започва на ${formatDate(event.startsAt)}.`;
  }
  return `${name} приключи на ${formatDate(event.endsAt)}.`;
}

/**
 * The scoring board of the selected event: its categories as tabs and, per
 * tab, every participant with code, first name and scores. Jurors score from
 * here while the event runs (read-only otherwise); scoring admins review every
 * juror's scores and correct them at any time; coordinators only review.
 */
export function ScoringBoardPage() {
  const me = useMe();
  const { eventId, eventSlug } = useScopedEvent();
  const allowed = canViewScoringBoard(me.data);
  const watchesAll = canWatchAllScoring(me.data);
  const overview = useScoringOverview(eventId || undefined, allowed);
  const markTurnedIn = useMarkTurnedIn(eventId);

  const search = useSearch({ strict: false }) as ScoringSearch;
  const navigate = useNavigate();
  // Tabs, sort and filters replace the history entry; opening and closing
  // the expanded view adds one, so Back closes it.
  const setSearch = (patch: Partial<ScoringSearch>, replace = true) =>
    void navigate({
      to: "/scoring/$eventSlug/table",
      params: { eventSlug },
      search: { ...search, ...patch },
      replace,
    });

  const data = overview.data;
  const scopes = data?.scopes ?? [];
  const selected =
    scopes.find((scope) => scopeKey(scope) === search.scope) ?? scopes[0];
  const boardScope =
    data && selected
      ? {
          eventId: data.event.id,
          categoryId: selected.categoryId,
          subcategoryId: selected.subcategoryId,
        }
      : undefined;
  const board = useScoringBoard(boardScope);
  // Others' changes come by polling; each changed row lights up for a moment.
  const live = useLiveHighlight();
  const liveChanges = useScoringBoardLiveChanges(
    boardScope,
    Boolean(board.data),
    { onChanged: live.highlight },
  );
  const expanded = search.expanded === true;
  const columns = search.cols ?? "new";
  // Switches between the classic and the new column order; kept in the URL.
  const columnsToggle = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => setSearch({ cols: columns === "new" ? "classic" : undefined })}
      className="gap-1.5 font-medium"
      title={
        columns === "new"
          ? "Колоните в старата подредба"
          : "Код, име, точките, статус и действия първи, останалите колони накрая"
      }
    >
      <Columns3 className="size-4" />
      {columns === "new" ? "Стара подредба" : "Нова подредба"}
    </Button>
  );


  const [scoring, setScoring] = useState<ScoringBoardParticipant | null>(null);
  // The juror opened their finished scores to correct them.
  const [correctingMine, setCorrectingMine] = useState(false);
  const [confirmTurnIn, setConfirmTurnIn] =
    useState<ScoringBoardParticipant | null>(null);
  const [correction, setCorrection] = useState<JurorCorrectionTarget | null>(
    null,
  );

  const openScoring = (participant: ScoringBoardParticipant) => {
    setCorrectingMine(false);
    setScoring(participant);
  };

  const handleConfirmTurnIn = () => {
    const participant = confirmTurnIn;
    if (!participant) return;
    markTurnedIn.mutate(
      {
        registrationId: participant.registrationId,
        categoryId: selected?.categoryId,
      },
      {
      onSuccess: () => {
        toast.success(
          participant.group
            ? `Групата „${participant.group.name}“ е отбелязана като предала`
            : `${participantLabel(participant)} е отбелязан като предал`,
        );
        setConfirmTurnIn(null);
        // An admin who also scores here goes straight on to scoring.
        if (board.data?.canScore) {
          openScoring({
            ...participant,
            turnedIn: true,
            turnedInAt: new Date().toISOString(),
          });
        }
      },
      onError: (e) =>
        toast.error(e instanceof Error ? e.message : "Възникна грешка"),
      },
    );
  };

  if (overview.isLoading || !eventId) {
    return <Skeleton className="h-60 w-full" />;
  }

  if (overview.isError || !data) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-destructive">
          {overview.error instanceof Error
            ? overview.error.message
            : "Неуспешно зареждане на оценяването."}
        </CardContent>
      </Card>
    );
  }

  const event = data.event;
  const liveIndicator = board.data ? (
    <LiveRefreshIndicator status={liveChanges.status} />
  ) : null;

  return (
    <div className={expanded ? "flex min-h-0 flex-1 flex-col gap-3" : "space-y-4"}>
      {expanded ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <PageTitle>Оценяване</PageTitle>
            {liveIndicator}
          </div>
          <p className="text-sm text-muted-foreground">
            {event.shortName} · Текущ етап: {event.currentPhaseName ?? "без етап"}
          </p>
          <div className="ml-auto flex flex-wrap gap-2">
          {columnsToggle}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSearch({ expanded: undefined }, false)}
            className="gap-1.5 font-medium"
          >
            <Minimize2 className="size-4" />
            Затвори разширения изглед
          </Button>
          </div>
        </div>
      ) : (
        <PageHeader
          eyebrow={event.shortName}
          title="Оценяване"
          badge={liveIndicator}
          description={`${event.name} · Текущ етап: ${event.currentPhaseName ?? "без етап"}`}
          actions={
            <>
            {columnsToggle}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSearch({ expanded: true }, false)}
              className="gap-1.5 font-medium"
            >
              <Maximize2 className="size-4" />
              Разширен изглед
            </Button>
            </>
          }
        />
      )}

      {data.window !== "active" && (
        <Card className="border-amber-500/40 bg-amber-500/10">
          <CardContent className="py-3 text-sm">
            {windowReason(data)} Журито не може да оценява извън времето на
            състезанието, затова страницата е само за четене
            {data.isAdmin ? "; като администратор можете да коригирате оценките" : ""}.
          </CardContent>
        </Card>
      )}

      {scopes.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            {watchesAll
              ? "В това състезание няма категории с критерии за оценяване."
              : "Не сте разпределени към категория в това състезание."}
          </CardContent>
        </Card>
      ) : (
        <>
          {scopes.length > 1 && selected && (
            <Tabs
              value={scopeKey(selected)}
              onValueChange={(value) => setSearch({ scope: value })}
            >
              <ModuleTabsList>
                {scopes.map((scope) => (
                  <ModuleTabsTrigger key={scopeKey(scope)} value={scopeKey(scope)}>
                    {scopeLabel(scope)}
                  </ModuleTabsTrigger>
                ))}
              </ModuleTabsList>
            </Tabs>
          )}
          {scopes.length === 1 && selected && (
            <h2 className="text-base font-semibold">{scopeLabel(selected)}</h2>
          )}

          {board.isLoading ? (
            <Skeleton className="h-60 w-full" />
          ) : board.isError || !board.data ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-destructive">
                {board.error instanceof Error
                  ? board.error.message
                  : "Неуспешно зареждане на участниците."}
              </CardContent>
            </Card>
          ) : (
            <ScoringBoardTable
              board={board.data}
              isHighlighted={live.isHighlighted}
              fill={expanded}
              columns={columns}
              sort={search.sort ?? "code"}
              direction={
                search.dir ?? defaultSortDirection(search.sort ?? "code")
              }
              onSortChange={(sort, dir) => setSearch({ sort, dir })}
              mineOnly={search.mine ?? false}
              onMineOnlyChange={(mine) =>
                setSearch({ mine: mine || undefined })
              }
              onScore={openScoring}
              onCorrectMine={(participant) => {
                setCorrectingMine(true);
                setScoring(participant);
              }}
              onMarkTurnedIn={setConfirmTurnIn}
              onCorrect={(participant, juror) =>
                setCorrection({
                  registrationId: participant.registrationId,
                  participantLabel: participantLabel(participant),
                  juror,
                  jurorName: juror.name ?? UNKNOWN_JUROR,
                  criteria: board.data!.criteria.filter((c) =>
                    participant.criterionIds.includes(c.id),
                  ),
                })
              }
            />
          )}
        </>
      )}

      {watchesAll && !expanded && (
        <ScoringActivityFeed
          activity={liveChanges.activity}
          participantNameOf={(registrationId) => {
            const row = board.data?.participants.find(
              (p) => p.registrationId === registrationId,
            );
            return row?.group?.name ?? row?.name ?? null;
          }
          }
        />
      )}

      <ScoreParticipantSheet
        registrationId={scoring?.registrationId ?? null}
        categoryId={selected?.categoryId}
        participantCode={scoring?.code}
        participantName={scoring?.name}
        group={
          scoring?.group
            ? {
                name: scoring.group.name,
                members: scoring.group.members.map((m) =>
                  m.name ? `${m.code} · ${m.name}` : String(m.code),
                ),
              }
            : null
        }
        canCorrect={board.data?.canScore ?? false}
        startInCorrection={correctingMine}
        currentPhaseName={board.data?.currentPhaseName ?? null}
        onOpenChange={(open) => {
          if (!open) setScoring(null);
        }}
      />

      <CorrectJurorScoresSheet
        target={correction}
        onOpenChange={(open) => {
          if (!open) setCorrection(null);
        }}
      />

      <AlertDialog
        open={confirmTurnIn !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmTurnIn(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Отбелязване като предал</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmTurnIn
                ? `Потвърждавате ли, че ${
                    confirmTurnIn.group
                      ? `групата „${confirmTurnIn.group.name}“ е предала работата си (за всички членове)`
                      : `${participantLabel(confirmTurnIn)} е предал работата си`
                  }? Действието се записва в историята и може да бъде отменено от „Предадени работи“.`
                : null}
            </AlertDialogDescription>
            {confirmTurnIn && !confirmTurnIn.attended && (
              <p className="rounded-md bg-[color-mix(in_oklab,var(--warning)_14%,transparent)] px-3 py-2 text-sm">
                Участникът не е отбелязан като пристигнал в Регистратурата.
                Проверете там дали е дошъл той или някой на негово място.
              </p>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={markTurnedIn.isPending}>
              Отказ
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={markTurnedIn.isPending}
              onClick={(e) => {
                e.preventDefault();
                handleConfirmTurnIn();
              }}
            >
              Потвърди
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
