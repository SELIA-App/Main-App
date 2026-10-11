import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { LayoutDashboard, LogOut } from "lucide-react";
import { canScore, useMe } from "@/application/me";
import { BackofficeAccessScreen } from "@/ui/components/BackofficeAccessScreen";
import { useScoringQueue, useScoringRealtime } from "@/application/scoring";
import type {
  ScoringQueueEvent,
  ScoringQueueParticipant,
  ScoringState,
} from "@/core/entities";
import { ScoreParticipantSheet } from "@/ui/components/admin/ScoreParticipantSheet";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useAuth } from "@/ui/hooks/useAuth";

const STATE_STYLE: Record<ScoringState, string> = {
  todo: "bg-muted text-muted-foreground",
  draft: "bg-amber-500",
  finished: "bg-emerald-600",
};
const STATE_LABEL: Record<ScoringState, string> = {
  todo: "За оценяване",
  draft: "Чернова",
  finished: "Оценено",
};

/**
 * The judge-facing scoring view (top-level, gated on `manage:scores`). Lists the
 * participants the signed-in judge is assigned to score, grouped by event, and
 * opens the scoring dialog per participant. Participants show by code (blind).
 */
export function JudgeScoringPage() {
  const { isAuthenticated, isLoading, login, logout } = useAuth();
  const me = useMe(isAuthenticated);
  const allowed = isAuthenticated && canScore(me.data);
  const queue = useScoringQueue(allowed);
  const realtime = useScoringRealtime(allowed);

  const [scoring, setScoring] = useState<{
    id: string;
    label: string;
  } | null>(null);

  const accessScreen = isLoading || (isAuthenticated && me.isLoading) ? (
    <BackofficeAccessScreen state="loading" />
  ) : !isAuthenticated ? (
    <BackofficeAccessScreen
      state="login"
      onLogin={() => login(window.location.pathname + window.location.search)}
    />
  ) : me.isError ? (
    <BackofficeAccessScreen
      state="error"
      error={me.error}
      onRetry={() => void me.refetch()}
      onLogin={() => login(window.location.pathname + window.location.search)}
      retrying={me.isFetching}
    />
  ) : !allowed ? (
    me.data ? (
      <BackofficeAccessScreen
        state="module-denied"
        moduleId="scoring"
        principal={me.data}
      />
    ) : (
      <BackofficeAccessScreen state="no-access" />
    )
  ) : null;

  if (accessScreen) {
    return <div className="mx-auto max-w-3xl px-4 py-10">{accessScreen}</div>;
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Оценяване</h1>
          <p className="text-sm text-muted-foreground">
            Участниците, разпределени към вас, подредени по състезание.
          </p>
        </div>
        {isAuthenticated && (
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/" aria-label="Към таблото" title="Към таблото">
                <LayoutDashboard />
                <span className="hidden sm:inline">Към таблото</span>
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => logout()}>
              <LogOut />
              <span className="hidden sm:inline">Изход</span>
            </Button>
          </div>
        )}
      </div>

      {queue.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : queue.data && queue.data.events.length > 0 ? (
        <div className="space-y-6">
          {queue.data.events.map((event) => (
            <EventQueueCard
              key={event.eventId}
              event={event}
              activeScorers={realtime.activeScorers}
              onScore={(participant) => {
                if (participant.state !== "finished") {
                  realtime.startScoring(participant.registrationId);
                }
                setScoring({
                  id: participant.registrationId,
                  label: `#${participant.code}`,
                });
              }}
            />
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Все още нямате участници за оценяване. Организаторите разпределят журито по категории.
          </CardContent>
        </Card>
      )}

      <ScoreParticipantSheet
        registrationId={scoring?.id ?? null}
        participantLabel={scoring?.label}
        onOpenChange={(open) => {
          if (!open && scoring) {
            realtime.stopScoring(scoring.id);
            setScoring(null);
          }
        }}
        onFinished={() => {
          if (scoring) realtime.markScored(scoring.id);
        }}
      />
    </div>
  );
}

function EventQueueCard({
  event,
  onScore,
  activeScorers,
}: {
  event: ScoringQueueEvent;
  onScore: (participant: ScoringQueueParticipant) => void;
  activeScorers: Map<string, number>;
}) {
  const graded = event.participants.filter(
    (p) => p.state === "finished" || p.capacityReached,
  );
  const pending = event.participants.filter(
    (p) => p.state !== "finished" && !p.capacityReached,
  );

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">{event.eventName}</CardTitle>
            <CardDescription className="mt-1">
              Текущ етап: {event.currentPhaseName ?? "Без етап"}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <QueueSection
          title="За оценяване"
          participants={pending}
          emptyMessage="Всички участници са оценени."
          onScore={onScore}
          activeScorers={activeScorers}
        />
        <QueueSection
          title="Вече оценени"
          participants={graded}
          emptyMessage="Все още няма оценени участници."
          onScore={onScore}
          activeScorers={activeScorers}
          graded
        />
      </CardContent>
    </Card>
  );
}

function QueueSection({
  title,
  participants,
  emptyMessage,
  onScore,
  graded = false,
  activeScorers,
}: {
  title: string;
  participants: ScoringQueueParticipant[];
  emptyMessage: string;
  onScore: (participant: ScoringQueueParticipant) => void;
  graded?: boolean;
  activeScorers: Map<string, number>;
}) {
  const sortedParticipants = [...participants].sort(
    (a, b) =>
      (activeScorers.get(a.registrationId) ?? 0) -
      (activeScorers.get(b.registrationId) ?? 0),
  );
  return (
    <section className={graded ? "border-t bg-muted/20" : "border-t"}>
      <div className="flex items-center justify-between px-6 py-2.5">
        <h2 className="text-sm font-semibold">{title}</h2>
        <span className="text-xs tabular-nums text-muted-foreground">
          {participants.length}
        </span>
      </div>
      {participants.length === 0 ? (
        <p className="border-t px-6 py-4 text-sm text-muted-foreground">
          {emptyMessage}
        </p>
      ) : (
        <div className="divide-y border-t">
          {sortedParticipants.map((participant) => (
            <QueueRow
              key={participant.registrationId}
              participant={participant}
              onScore={() => onScore(participant)}
              activeScorers={activeScorers.get(participant.registrationId) ?? 0}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function QueueRow({
  participant: p,
  onScore,
  activeScorers,
}: {
  participant: ScoringQueueParticipant;
  onScore: () => void;
  activeScorers: number;
}) {
  const scope = [p.categoryName, p.subcategoryName].filter(Boolean).join(" · ");
  return (
    <div className="flex items-center justify-between gap-4 px-6 py-3">
      <div className="min-w-0">
        <div className="font-mono font-medium tabular-nums">#{p.code}</div>
        {scope && (
          <div className="truncate text-xs text-muted-foreground">{scope}</div>
        )}
      </div>
      <div className="flex items-center gap-3">
        {activeScorers > 0 && (
          <Badge variant="secondary" className="tabular-nums">
            Оценяват: {activeScorers}
          </Badge>
        )}
        <Badge className="bg-brand-blue tabular-nums">
          Оценили {p.finishedJurors}/{p.maxExaminers || "∞"}
        </Badge>
        <Badge className={STATE_STYLE[p.state]}>
          {p.capacityReached ? "Запълнено" : STATE_LABEL[p.state]}
        </Badge>
        <Button
          variant="outline"
          size="sm"
          onClick={onScore}
          disabled={p.capacityReached && p.state !== "finished"}
        >
          {p.capacityReached && p.state !== "finished"
            ? "Недостъпно"
            : p.state === "finished"
              ? "Преглед"
              : "Оцени"}
        </Button>
      </div>
    </div>
  );
}
