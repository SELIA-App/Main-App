import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  useCorrectMyScores,
  useFinishScores,
  useScoringContext,
  useSubmitScores,
} from "@/application/scoring";
import type { ScoreInput } from "@/core/entities";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";
import { PhaseLockInfo } from "@/ui/components/scoring/PhaseLockInfo";
import { createSerialQueue } from "@/ui/lib/serialQueue";
import { PointsError, PointsInput } from "@/ui/components/scoring/PointsInput";
import {
  formatPoints,
  nothingToScoreReason,
  phaseLockReason,
  pointsError,
} from "@/ui/lib/scoringBoard";

interface ScoreParticipantSheetProps {
  /** The registration to score; `null` keeps the sheet closed. */
  registrationId: string | null;
  /** The category being scored; absent means the person's main category. */
  categoryId?: string;
  /** The participant's code, shown large. */
  participantCode?: string;
  /** The participant's name, shown smaller under the code. */
  participantName?: string | null;
  /**
   * A group category: the Participant group scored, shown instead of the
   * code, with its members under it. Every member gets these scores.
   */
  group?: { name: string; members: string[] } | null;
  /** The event runs, so finished scores may be corrected. */
  canCorrect?: boolean;
  /** Open straight in correction mode (the board's „Коригирай“). */
  startInCorrection?: boolean;
  /** The event's current phase, named in the locked criteria's reason. */
  currentPhaseName?: string | null;
  onOpenChange: (open: boolean) => void;
  onFinished?: () => void;
}

const errMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Възникна неочаквана грешка";

/** Drafts are saved this long after the last keystroke. */
const AUTOSAVE_DELAY_MS = 2_000;

type SaveStatus =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: Date }
  | { kind: "error"; message: string };

const timeFormat = new Intl.DateTimeFormat("bg-BG", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export function ScoreParticipantSheet({
  registrationId,
  categoryId,
  participantCode,
  participantName,
  group = null,
  canCorrect = false,
  startInCorrection = false,
  currentPhaseName = null,
  onOpenChange,
  onFinished,
}: ScoreParticipantSheetProps) {
  const open = registrationId !== null;
  const context = useScoringContext(registrationId ?? undefined, open, categoryId);
  const submit = useSubmitScores(registrationId ?? "", categoryId);
  const finish = useFinishScores(registrationId ?? "", categoryId);
  const correctMine = useCorrectMyScores(registrationId ?? "", categoryId);
  // Finished scores are read-only until the juror chooses to correct them.
  const [correcting, setCorrecting] = useState(false);

  // Local editable values keyed by criterion id, seeded once per participant
  // from the context (later refetches must not clobber what is being typed).
  const [values, setValues] = useState<Record<string, string>>({});
  // What the server holds, so auto-save only sends values that changed.
  const savedRef = useRef<Record<string, string>>({});
  const seededForRef = useRef<string | null>(null);
  const [status, setStatus] = useState<SaveStatus>({ kind: "idle" });
  // Every write (draft, close-save, finish) goes through one queue, so
  // „Приключи“ waits for a draft in flight and a late draft can never land
  // after the final values.
  const queueRef = useRef(createSerialQueue());
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    if (!open) {
      seededForRef.current = null;
      setStatus({ kind: "idle" });
      setCorrecting(false);
      return;
    }
    setCorrecting(startInCorrection && canCorrect);
    if (!context.data || seededForRef.current === registrationId) return;
    seededForRef.current = registrationId;
    const seeded = Object.fromEntries(
      context.data.myScores.map((s) => [s.criterionId, s.value.toFixed(1)]),
    );
    savedRef.current = seeded;
    setValues(seeded);
  }, [open, registrationId, context.data, startInCorrection, canCorrect]);

  const data = context.data;
  const readOnly = data?.finishedByMe ?? false;
  // The first field that cannot be saved: nothing is saved and the other
  // fields wait until it is fixed.
  const errors = new Map(
    (data?.criteria ?? []).flatMap((c) => {
      const error = pointsError(values[c.id] ?? "", c.maxPoints);
      return error ? [[c.id, error] as const] : [];
    }),
  );
  const invalidId = errors.keys().next().value ?? null;

  const total = useMemo(
    () => Object.values(values).reduce((sum, v) => sum + (Number(v) || 0), 0),
    [values],
  );

  const toScoreInputs = (): ScoreInput[] =>
    (data?.criteria ?? []).map((c) => ({
      criterionId: c.id,
      value: Number(values[c.id] ?? 0),
    }));

  /** Changed values that are valid to save (in range, on the point-step grid). */
  const dirtyInputs = useCallback((): ScoreInput[] => {
    if (!data) return [];
    // Nothing is saved while any field is invalid.
    if (
      data.criteria.some((c) =>
        pointsError(values[c.id] ?? "", c.maxPoints),
      )
    ) {
      return [];
    }
    return data.criteria.flatMap((c) => {
      const raw = values[c.id] ?? "";
      const value = Number(raw);
      if (raw.trim() === "" || !Number.isFinite(value)) return [];
      // Unchanged when it is the same number („7“ saved, „7.0“ shown).
      const saved = savedRef.current[c.id];
      if (saved !== undefined && Number(saved) === value) return [];
      if (value < 0 || value > c.maxPoints) return [];
      return [{ criterionId: c.id, value }];
    });
  }, [data, values]);

  // `mutate` is stable across renders, unlike the mutation result object, so
  // depending on it keeps the auto-save timer from resetting on every render.
  const submitAsync = submit.mutateAsync;
  const save = useCallback(
    (inputs: ScoreInput[]) => {
      if (inputs.length === 0) return;
      setStatus({ kind: "saving" });
      void queueRef.current
        .add(() => submitAsync(inputs))
        .then(
          () => {
            for (const input of inputs) {
              savedRef.current[input.criterionId] = String(input.value);
            }
            setStatus({ kind: "saved", at: new Date() });
          },
          (e) => setStatus({ kind: "error", message: errMessage(e) }),
        );
    },
    [submitAsync],
  );

  // Auto-save the draft a moment after the last change.
  useEffect(() => {
    if (!open || readOnly || finishing) return;
    const inputs = dirtyInputs();
    if (inputs.length === 0) return;
    const timer = window.setTimeout(() => save(inputs), AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [open, readOnly, finishing, dirtyInputs, save]);

  // Closing saves whatever is still pending instead of dropping it.
  const handleOpenChange = (next: boolean) => {
    if (!next && !readOnly) save(dirtyInputs());
    onOpenChange(next);
  };

  // A correction sends only the changed values; they stay finished. The
  // sheet closes once it is saved, or at once when nothing changed.
  const handleCorrect = () => {
    if (correctMine.isPending) return;
    const inputs = dirtyInputs();
    if (inputs.length === 0) {
      setCorrecting(false);
      onOpenChange(false);
      return;
    }
    correctMine.mutate(inputs, {
      onSuccess: () => {
        for (const input of inputs) {
          savedRef.current[input.criterionId] = String(input.value);
        }
        toast.success("Оценката е коригирана");
        setCorrecting(false);
        onOpenChange(false);
      },
      onError: (e) => toast.error(errMessage(e)),
    });
  };

  // Finish queues behind any draft in flight, then persists the current
  // values and marks scoring complete. It is never blocked by a draft save.
  const finishAsync = finish.mutateAsync;
  const handleFinish = () => {
    if (finishing) return;
    const inputs = toScoreInputs();
    setFinishing(true);
    queueRef.current
      .add(async () => {
        await submitAsync(inputs);
        await finishAsync();
      })
      .then(
        () => {
          toast.success("Оценяването е приключено");
          onFinished?.();
          onOpenChange(false);
        },
        (e) => toast.error(errMessage(e)),
      )
      .finally(() => setFinishing(false));
  };

  const pending = finishing || finish.isPending || correctMine.isPending;
  const editable = !readOnly || correcting;

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 sm:max-w-md"
      >
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            {group ? "Оценяване на група" : "Оценяване на участник"}
            {readOnly && !correcting && <Badge variant="success">Оценено</Badge>}
            {correcting && <Badge variant="warning">Корекция</Badge>}
          </SheetTitle>
          <SheetDescription asChild>
            {group ? (
              <div>
                <p className="text-2xl font-bold tracking-tight text-foreground">
                  {group.name || "Група"}
                </p>
                <p className="text-base">{group.members.join(", ")}</p>
                <p className="mt-1 text-xs">
                  Всички членове на групата получават тези оценки.
                </p>
              </div>
            ) : participantCode ? (
              <div>
                <p className="font-mono text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {participantCode}
                </p>
                {participantName ? (
                  <p className="text-base">{participantName}</p>
                ) : null}
              </div>
            ) : (
              <p>Въведете стойност за всеки критерий.</p>
            )}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-4">
          {context.isLoading && (
            <p className="py-6 text-sm text-muted-foreground">
              Зареждане на критериите…
            </p>
          )}

          {context.isError && (
            <p className="py-6 text-sm text-destructive">
              {errMessage(context.error)}
            </p>
          )}

          {data && (
            <div className="flex flex-col gap-4 py-2">
              {data.criteria.length === 0 && (
                <p className="text-base text-muted-foreground">
                  {nothingToScoreReason(data.lockedCriteria, currentPhaseName) ??
                    "Няма критерии, които да оценявате за този участник. Ако това не е очаквано, обърнете се към администратора на оценяването."}
                </p>
              )}
              {data.criteria.map((c) => (
                <div key={c.id} className="space-y-1">
                <div className="flex items-center justify-between gap-4">
                  <Label htmlFor={`crit-${c.id}`} className="flex-1 text-base leading-snug">
                    {c.name}
                  </Label>
                  {/* The most points right after the field, as „7 / 12“. */}
                  <span className="flex shrink-0 items-center gap-1.5">
                    <PointsInput
                      id={`crit-${c.id}`}
                      className="h-10 w-24 text-lg tabular-nums md:text-lg"
                      max={c.maxPoints}
                      disabled={
                        !editable ||
                        pending ||
                        (invalidId !== null && invalidId !== c.id)
                      }
                      error={errors.get(c.id) ?? null}
                      value={values[c.id] ?? ""}
                      onChange={(value) =>
                        setValues((prev) => ({ ...prev, [c.id]: value }))
                      }
                    />
                    <span className="min-w-8 text-base whitespace-nowrap text-muted-foreground tabular-nums">
                      / {c.maxPoints}
                    </span>
                  </span>
                </div>
                <PointsError id={`crit-${c.id}`} error={errors.get(c.id) ?? null} />
                </div>
              ))}

              {data.lockedCriteria.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-4 text-muted-foreground"
                >
                  <span className="flex flex-1 items-center gap-1.5 text-base">
                    {c.name}
                    <PhaseLockInfo
                      reason={phaseLockReason(
                        c.phaseName || null,
                        currentPhaseName,
                        c.upcoming,
                      )}
                    />
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <Input
                      type="number"
                      className="h-10 w-24 text-lg tabular-nums md:text-lg"
                      aria-label={c.name}
                      disabled
                      placeholder="—"
                      value={c.value === null ? "" : c.value.toFixed(1)}
                      readOnly
                    />
                    <span className="min-w-8 text-base whitespace-nowrap tabular-nums">
                      / {c.maxPoints}
                    </span>
                  </span>
                </div>
              ))}

              {data.criteria.length > 0 && (
                <div className="flex items-center justify-between border-t pt-3 text-lg font-semibold">
                  <span>Общо</span>
                  <span className="tabular-nums">{formatPoints(total)}</span>
                </div>
              )}
            </div>
          )}
        </div>

        <SheetFooter>
          {data && !readOnly && data.criteria.length > 0 && (
            <p
              className={`min-h-8 text-sm ${invalidId !== null || status.kind === "error" ? "text-destructive" : "text-muted-foreground"}`}
              aria-live="polite"
            >
              {invalidId !== null &&
                "Черновата не се запазва, докато има невалидна стойност."}
              {invalidId === null && status.kind === "saving" && "Чернова: запазва се…"}
              {invalidId === null && status.kind === "saved" &&
                `Чернова: запазено в ${timeFormat.format(status.at)}`}
              {invalidId === null && status.kind === "error" &&
                `Черновата не е запазена: ${status.message}`}
              {invalidId === null && status.kind === "idle" &&
                "Черновата се запазва автоматично."}
            </p>
          )}
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={pending}
          >
            Затвори
          </Button>
          {data && !readOnly && data.criteria.length > 0 && (
            <Button
              onClick={handleFinish}
              disabled={pending || invalidId !== null}
            >
              {finishing && <Loader2 className="animate-spin" />}
              {finishing ? "Приключва се…" : "Приключи оценяването"}
            </Button>
          )}
          {data && readOnly && canCorrect && !correcting && (
            <Button variant="outline" onClick={() => setCorrecting(true)}>
              Коригирай
            </Button>
          )}
          {correcting && (
            <Button onClick={handleCorrect} disabled={pending || invalidId !== null}>
              {correctMine.isPending && <Loader2 className="animate-spin" />}
              {correctMine.isPending ? "Запазва се…" : "Запази корекцията"}
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
