import { useState } from "react";
import { LogIn, LogOut } from "lucide-react";
import { canScore, useMe } from "@/application/me";
import { useScoringQueue } from "@/application/scoring";
import type { ScoringQueueParticipant, ScoringState } from "@/core/entities";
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
  finished: "Приключено",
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

  const [scoring, setScoring] = useState<{
    id: string;
    label: string;
  } | null>(null);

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
          <Button variant="ghost" size="sm" onClick={() => logout()}>
            <LogOut /> Изход
          </Button>
        )}
      </div>

      {!isAuthenticated ? (
        <Card className="mx-auto max-w-md">
          <CardHeader>
            <CardTitle>Вход за оценители</CardTitle>
            <CardDescription>
              Влезте с профила си на оценител, за да оценявате разпределените към вас участници.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => login()}>
              <LogIn /> Вход
            </Button>
          </CardContent>
        </Card>
      ) : isLoading || me.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : !allowed ? (
        <Card className="mx-auto max-w-md border-destructive">
          <CardHeader>
            <CardTitle>Нямате роля на оценител</CardTitle>
            <CardDescription>
              В профила ви липсва разрешение <code>manage:scores</code>. Помолете
              организатор да ви даде роля на оценител в Logto.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : queue.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : queue.data && queue.data.events.length > 0 ? (
        <div className="space-y-6">
          {queue.data.events.map((event) => (
            <Card key={event.eventId}>
              <CardHeader>
                <CardTitle className="text-base">{event.eventName}</CardTitle>
                <CardDescription>
                  {event.participants.length === 1
                    ? "1 участник за оценяване"
                    : `${event.participants.length} участници за оценяване`}
                </CardDescription>
              </CardHeader>
              <CardContent className="divide-y p-0">
                {event.participants.map((p) => (
                  <QueueRow
                    key={p.registrationId}
                    participant={p}
                    onScore={() =>
                      setScoring({
                        id: p.registrationId,
                        label: `#${p.code}`,
                      })
                    }
                  />
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Все още нямате участници за оценяване. Организаторът разпределя оценителите към категориите.
          </CardContent>
        </Card>
      )}

      <ScoreParticipantSheet
        registrationId={scoring?.id ?? null}
        participantLabel={scoring?.label}
        onOpenChange={(open) => {
          if (!open) setScoring(null);
        }}
      />
    </div>
  );
}

function QueueRow({
  participant: p,
  onScore,
}: {
  participant: ScoringQueueParticipant;
  onScore: () => void;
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
        <Badge className={STATE_STYLE[p.state]}>{STATE_LABEL[p.state]}</Badge>
        <Button variant="outline" size="sm" onClick={onScore}>
          {p.state === "finished" ? "Преглед" : "Оцени"}
        </Button>
      </div>
    </div>
  );
}
