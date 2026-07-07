import { useState } from "react";
import { LogIn, LogOut } from "lucide-react";
import { canScore, useMe } from "@/application/me";
import { useScoringQueue } from "@/application/scoring";
import type { ScoringQueueParticipant, ScoringState } from "@/core/entities";
import { ScoreParticipantDialog } from "@/ui/components/admin/ScoreParticipantDialog";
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
  todo: "To score",
  draft: "Draft",
  finished: "Finished",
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
          <h1 className="text-2xl font-semibold">Scoring</h1>
          <p className="text-sm text-muted-foreground">
            Participants assigned to you, grouped by event.
          </p>
        </div>
        {isAuthenticated && (
          <Button variant="ghost" size="sm" onClick={() => logout()}>
            <LogOut /> Sign out
          </Button>
        )}
      </div>

      {!isAuthenticated ? (
        <Card className="mx-auto max-w-md">
          <CardHeader>
            <CardTitle>Judge sign in</CardTitle>
            <CardDescription>
              Sign in with your judge account to score assigned participants.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => login()}>
              <LogIn /> Sign in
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
            <CardTitle>Not a judge</CardTitle>
            <CardDescription>
              Your account lacks the <code>manage:scores</code> scope. Ask an
              organizer to grant the judge role in Logto.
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
                  {event.participants.length} participant
                  {event.participants.length === 1 ? "" : "s"} to score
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
            You have no participants to score yet. An organizer assigns judges to
            categories.
          </CardContent>
        </Card>
      )}

      <ScoreParticipantDialog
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
          {p.state === "finished" ? "Review" : "Score"}
        </Button>
      </div>
    </div>
  );
}
