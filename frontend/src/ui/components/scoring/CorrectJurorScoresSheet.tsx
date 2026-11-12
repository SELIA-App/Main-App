import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useCorrectJurorScores } from "@/application/scoring";
import type { ScoreInput, ScoringBoardJuror } from "@/core/entities";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { pointsError } from "@/ui/lib/scoringBoard";
import { PointsError, PointsInput } from "./PointsInput";
import { Label } from "@/ui/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";

const errMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Възникна неочаквана грешка";

export interface JurorCorrectionTarget {
  registrationId: string;
  participantLabel: string;
  juror: ScoringBoardJuror;
  jurorName: string;
  criteria: { id: string; name: string; maxPoints: number }[];
}

/**
 * Organizer correction of one juror's scores for one participant. Only values
 * the juror already entered are editable; their draft/finished state is kept.
 */
export function CorrectJurorScoresSheet({
  target,
  onOpenChange,
}: {
  target: JurorCorrectionTarget | null;
  onOpenChange: (open: boolean) => void;
}) {
  const correct = useCorrectJurorScores(target?.registrationId ?? "");
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!target) return;
    setValues(
      Object.fromEntries(
        Object.entries(target.juror.scores).map(([id, v]) => [id, v.toFixed(1)]),
      ),
    );
  }, [target]);

  const errors = new Map(
    (target?.criteria ?? []).flatMap((c) => {
      const error = pointsError(values[c.id] ?? "", c.maxPoints);
      return error ? [[c.id, error] as const] : [];
    }),
  );
  // While one field is invalid the others wait and nothing is saved.
  const invalidId = errors.keys().next().value ?? null;

  const changed = (): ScoreInput[] =>
    (target?.criteria ?? []).flatMap((c) => {
      const original = target?.juror.scores[c.id];
      const raw = values[c.id];
      if (original === undefined || raw === undefined) return [];
      const value = Number(raw);
      if (raw.trim() === "" || !Number.isFinite(value)) return [];
      return value === original ? [] : [{ criterionId: c.id, value }];
    });

  const handleSave = () => {
    if (!target || correct.isPending) return;
    const scores = changed();
    if (scores.length === 0) {
      onOpenChange(false);
      return;
    }
    correct.mutate(
      { jurySubject: target.juror.subject, scores },
      {
        onSuccess: () => {
          toast.success("Оценката е коригирана");
          onOpenChange(false);
        },
        onError: (e) => toast.error(errMessage(e)),
      },
    );
  };

  return (
    <Sheet open={target !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 sm:max-w-md"
      >
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            Корекция на оценка
            {target?.juror.state === "finished" ? (
              <Badge variant="success">Приключено</Badge>
            ) : (
              <Badge variant="warning">Чернова</Badge>
            )}
          </SheetTitle>
          <SheetDescription>
            {target
              ? `${target.jurorName} за участник ${target.participantLabel}. Промените се записват в дневника на действията.`
              : null}
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-2">
          {target?.criteria.map((c) => {
            const hasScore = target.juror.scores[c.id] !== undefined;
            return (
              <div key={c.id} className="space-y-1">
              <div className="flex items-center justify-between gap-4">
                <Label htmlFor={`fix-${c.id}`} className="flex-1">
                  {c.name}
                  <span className="ml-1 text-muted-foreground">
                    / {c.maxPoints}
                  </span>
                </Label>
                <PointsInput
                  id={`fix-${c.id}`}
                  className="w-24 tabular-nums"
                  max={c.maxPoints}
                  disabled={
                    !hasScore ||
                    correct.isPending ||
                    (invalidId !== null && invalidId !== c.id)
                  }
                  placeholder="—"
                  error={errors.get(c.id) ?? null}
                  value={values[c.id] ?? ""}
                  onChange={(value) =>
                    setValues((prev) => ({ ...prev, [c.id]: value }))
                  }
                />
              </div>
              <PointsError id={`fix-${c.id}`} error={errors.get(c.id) ?? null} />
              </div>
            );
          })}
          {target?.criteria.some(
            (c) => target.juror.scores[c.id] === undefined,
          ) && (
            <p className="text-xs text-muted-foreground">
              Критериите без оценка от журито не могат да се попълват от
              организатор.
            </p>
          )}
        </div>

        <SheetFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={correct.isPending}
          >
            Отказ
          </Button>
          <Button
            onClick={handleSave}
            disabled={correct.isPending || invalidId !== null}
          >
            {correct.isPending && <Loader2 className="animate-spin" />}
            {correct.isPending ? "Запазва се…" : "Запази корекцията"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
