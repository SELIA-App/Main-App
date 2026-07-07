import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  useFinishScores,
  useScoringContext,
  useSubmitScores,
} from "@/application/scoring";
import type { ScoreInput } from "@/core/entities";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";

interface ScoreParticipantDialogProps {
  /** The registration to score; `null` keeps the dialog closed. */
  registrationId: string | null;
  /** Display label for the participant (name / ID). */
  participantLabel?: string;
  onOpenChange: (open: boolean) => void;
}

const errMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

export function ScoreParticipantDialog({
  registrationId,
  participantLabel,
  onOpenChange,
}: ScoreParticipantDialogProps) {
  const open = registrationId !== null;
  const context = useScoringContext(registrationId ?? undefined, open);
  const submit = useSubmitScores(registrationId ?? "");
  const finish = useFinishScores(registrationId ?? "");

  // Local editable values keyed by criterion id, seeded from the context.
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    if (context.data) {
      setValues(
        Object.fromEntries(
          context.data.myScores.map((s) => [s.criterionId, String(s.value)]),
        ),
      );
    }
  }, [context.data]);

  const data = context.data;
  const readOnly = data?.finishedByMe ?? false;

  const total = useMemo(
    () =>
      Object.values(values).reduce((sum, v) => sum + (Number(v) || 0), 0),
    [values],
  );

  const toScoreInputs = (): ScoreInput[] =>
    (data?.criteria ?? []).map((c) => ({
      criterionId: c.id,
      value: Number(values[c.id] ?? 0),
    }));

  const handleSave = () =>
    submit.mutate(toScoreInputs(), {
      onSuccess: () => toast.success("Draft saved"),
      onError: (e) => toast.error(errMessage(e)),
    });

  // Finish persists the current values first, then marks scoring complete.
  const handleFinish = () =>
    submit.mutate(toScoreInputs(), {
      onSuccess: () =>
        finish.mutate(undefined, {
          onSuccess: () => {
            toast.success("Scoring finished");
            onOpenChange(false);
          },
          onError: (e) => toast.error(errMessage(e)),
        }),
      onError: (e) => toast.error(errMessage(e)),
    });

  const pending = submit.isPending || finish.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Score participant
            {readOnly && <Badge className="bg-emerald-600">Finished</Badge>}
          </DialogTitle>
          <DialogDescription>
            {participantLabel
              ? `Scoring ${participantLabel}.`
              : "Enter a value for each criterion."}
          </DialogDescription>
        </DialogHeader>

        {context.isLoading && (
          <p className="py-6 text-sm text-muted-foreground">Loading criteria…</p>
        )}

        {context.isError && (
          <p className="py-6 text-sm text-destructive">
            {errMessage(context.error)}
          </p>
        )}

        {data && (
          <div className="flex flex-col gap-4">
            {data.criteria.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No jury criteria apply to this participant.
              </p>
            )}
            {data.criteria.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-4"
              >
                <Label htmlFor={`crit-${c.id}`} className="flex-1">
                  {c.name}
                  <span className="ml-1 text-muted-foreground">
                    / {c.maxPoints}
                  </span>
                </Label>
                <Input
                  id={`crit-${c.id}`}
                  type="number"
                  className="w-24 tabular-nums"
                  min={0}
                  max={c.maxPoints}
                  step={data.pointStep}
                  disabled={readOnly || pending}
                  value={values[c.id] ?? ""}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [c.id]: e.target.value }))
                  }
                />
              </div>
            ))}

            {data.criteria.length > 0 && (
              <div className="flex items-center justify-between border-t pt-3 text-sm font-medium">
                <span>Total</span>
                <span className="tabular-nums">{total}</span>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Close
          </Button>
          {data && !readOnly && data.criteria.length > 0 && (
            <>
              <Button
                variant="secondary"
                onClick={handleSave}
                disabled={pending}
              >
                Save draft
              </Button>
              <Button onClick={handleFinish} disabled={pending}>
                Finish
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
