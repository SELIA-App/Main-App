import { useMemo, useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  canViewScoringBoard,
  canWatchAllScoring,
  isScoringAdmin,
  useMe,
} from "@/application/me";
import {
  useMarkTurnedIn,
  useScoringBoard,
  useScoringOverview,
  useScoringRealtime,
} from "@/application/scoring";
import { useJudges } from "@/application/scoringAdmin";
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
import { ScoringBoardTable } from "@/ui/components/scoring/ScoringBoardTable";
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
import { participantLabel, type ScoringSearch } from "@/ui/lib/scoringBoard";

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
  const realtime = useScoringRealtime(allowed, { organizer: watchesAll });
  const judges = useJudges(isScoringAdmin(me.data));
  const markTurnedIn = useMarkTurnedIn();

  const search = useSearch({ strict: false }) as ScoringSearch;
  const navigate = useNavigate();
  const setSearch = (patch: Partial<ScoringSearch>) =>
    void navigate({
      to: "/scoring/$eventSlug",
      params: { eventSlug },
      search: (prev: ScoringSearch) => ({ ...prev, ...patch }),
      replace: true,
    });

  const data = overview.data;
  const scopes = data?.scopes ?? [];
  const selected =
    scopes.find((scope) => scopeKey(scope) === search.scope) ?? scopes[0];
  const board = useScoringBoard(
    data && selected
      ? {
          eventId: data.event.id,
          categoryId: selected.categoryId,
          subcategoryId: selected.subcategoryId,
        }
      : undefined,
  );

  const judgeNames = useMemo(
    () =>
      new Map(
        (judges.data ?? []).map((judge) => [
          judge.subject,
          judge.name ?? judge.username ?? judge.email ?? judge.subject,
        ]),
      ),
    [judges.data],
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
    if (participant.myState !== "finished") {
      realtime.startScoring(participant.registrationId);
    }
    setCorrectingMine(false);
    setScoring(participant);
  };

  const handleConfirmTurnIn = () => {
    const participant = confirmTurnIn;
    if (!participant) return;
    markTurnedIn.mutate(participant.registrationId, {
      onSuccess: () => {
        toast.success(`${participantLabel(participant)} е отбелязан като предал`);
        setConfirmTurnIn(null);
        openScoring({
          ...participant,
          turnedIn: true,
          turnedInAt: new Date().toISOString(),
        });
      },
      onError: (e) =>
        toast.error(e instanceof Error ? e.message : "Възникна грешка"),
    });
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

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={event.shortName}
        title="Табло"
        description={`${event.name} · Текущ етап: ${event.currentPhaseName ?? "без етап"}`}
      />

      {data.window !== "active" && (
        <Card className="border-amber-500/40 bg-amber-500/10">
          <CardContent className="py-3 text-sm">
            {windowReason(data)} Журито не може да оценява извън времето на
            състезанието, затова таблото е само за четене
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
              activeScorers={realtime.activeScorers}
              scorerSubjects={realtime.scorerSubjects}
              flashing={realtime.flashing}
              judgeNames={judgeNames}
              sort={search.sort ?? "code"}
              direction={
                search.dir ?? (search.sort === "total" ? "desc" : "asc")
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
                  jurorName: judgeNames.get(juror.subject) ?? juror.subject,
                  criteria: board.data!.criteria.filter((c) =>
                    participant.criterionIds.includes(c.id),
                  ),
                  pointStep: participant.pointStep,
                })
              }
            />
          )}
        </>
      )}

      {watchesAll && (
        <ScoringActivityFeed
          activity={realtime.activity}
          nameOf={(subject) => judgeNames.get(subject) ?? subject}
          participantNameOf={(registrationId) =>
            board.data?.participants.find(
              (p) => p.registrationId === registrationId,
            )?.firstName ?? null
          }
        />
      )}

      <ScoreParticipantSheet
        registrationId={scoring?.registrationId ?? null}
        participantLabel={scoring ? participantLabel(scoring) : undefined}
        canCorrect={board.data?.canScore ?? false}
        startInCorrection={correctingMine}
        currentPhaseName={board.data?.currentPhaseName ?? null}
        onOpenChange={(open) => {
          if (!open && scoring) {
            realtime.stopScoring(scoring.registrationId);
            setScoring(null);
          }
        }}
        onFinished={() => {
          if (scoring) realtime.markScored(scoring.registrationId);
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
                ? `Потвърждавате ли, че ${participantLabel(confirmTurnIn)} е предал работата си? Действието се записва в дневника и може да бъде отменено само от бюрото за предадени работи.`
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
