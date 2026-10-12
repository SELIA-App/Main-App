import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useImportAutomaticScores } from "@/application/scoringAdmin";
import type { CategoryDto, ImportAutomaticScoresResult } from "@/core/entities";
import { parseCsv, type ParsedCsv } from "@/lib/csv";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";

interface AutomaticCriterionOption {
  key: string;
  categoryId: string;
  categoryName: string;
  criterionName: string;
  maxPoints: number;
}

export function ImportScoresDialog({
  open,
  onOpenChange,
  eventId,
  categories,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  categories: CategoryDto[];
}) {
  const criteria = useMemo<AutomaticCriterionOption[]>(
    () =>
      categories.flatMap((category) =>
        (category.scoreTemplate?.criteria ?? []).flatMap((criterion, index) =>
          criterion.computed
            ? [
                {
                  key: `${category.id}:${index}`,
                  categoryId: category.id,
                  categoryName: category.name,
                  criterionName: criterion.label,
                  maxPoints: criterion.maxPoints,
                },
              ]
            : [],
        ),
      ),
    [categories],
  );
  const [criterionKey, setCriterionKey] = useState("");
  const [csv, setCsv] = useState<ParsedCsv | null>(null);
  const [fileName, setFileName] = useState("");
  const [idColumn, setIdColumn] = useState("");
  const [scoreColumn, setScoreColumn] = useState("");
  const [localError, setLocalError] = useState<string>();
  const [result, setResult] = useState<ImportAutomaticScoresResult>();
  const importScores = useImportAutomaticScores(eventId);

  useEffect(() => {
    if (!criteria.some((criterion) => criterion.key === criterionKey)) {
      setCriterionKey(criteria[0]?.key ?? "");
    }
  }, [criteria, criterionKey]);

  const reset = () => {
    setCsv(null);
    setFileName("");
    setIdColumn("");
    setScoreColumn("");
    setLocalError(undefined);
    setResult(undefined);
  };

  const setOpen = (next: boolean) => {
    if (!next && importScores.isPending) return;
    if (!next) reset();
    onOpenChange(next);
  };

  const loadFile = async (file: File | undefined) => {
    reset();
    if (!file) return;
    try {
      const parsed = parseCsv(await file.text());
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setLocalError("CSV файлът няма заглавен ред или редове с данни.");
        return;
      }
      setCsv(parsed);
      setFileName(file.name);
      setIdColumn("0");
      const receivedPoints = parsed.headers.findIndex(
        (header) => header === "Получени точки",
      );
      setScoreColumn(receivedPoints >= 0 ? String(receivedPoints) : "");
    } catch {
      setLocalError("CSV файлът не може да бъде прочетен.");
    }
  };

  const submit = async () => {
    const criterion = criteria.find((item) => item.key === criterionKey);
    if (!criterion || !csv || idColumn === "" || scoreColumn === "") return;
    const idIndex = Number(idColumn);
    const scoreIndex = Number(scoreColumn);
    const invalidRows: number[] = [];
    const rows = csv.rows.flatMap((row, index) => {
      const id = (row[idIndex] ?? "").trim();
      const rawScore = (row[scoreIndex] ?? "")
        .trim()
        .replace(/[\s\u00a0]/g, "")
        .replace(",", ".");
      const score = Number(rawScore);
      if (!id || rawScore === "" || !Number.isFinite(score) || score < 0) {
        invalidRows.push(index + 2);
        return [];
      }
      return [{ id, score }];
    });
    if (invalidRows.length > 0) {
      setLocalError(
        `Невалиден идентификатор или резултат на редове: ${invalidRows.join(", ")}.`,
      );
      return;
    }

    setLocalError(undefined);
    setResult(undefined);
    try {
      const imported = await importScores.mutateAsync({
        categoryId: criterion.categoryId,
        criterionName: criterion.criterionName,
        rows,
      });
      setResult(imported);
      toast.success(`Импортирани оценки: ${imported.written}`);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Импортът на оценки е неуспешен",
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Import Scores</DialogTitle>
          <DialogDescription>
            Файлът се прочита локално. Към сървъра се изпращат само избраните
            колони за идентификатор и резултат.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="score-import-file">CSV файл</Label>
            <Input
              id="score-import-file"
              type="file"
              accept=".csv,text/csv"
              disabled={importScores.isPending}
              onChange={(event) => void loadFile(event.target.files?.[0])}
            />
            {fileName && (
              <p className="text-xs text-muted-foreground">
                {fileName} · {csv?.rows.length ?? 0} реда
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label>Criteria</Label>
            <Select
              value={criterionKey}
              onValueChange={setCriterionKey}
              disabled={importScores.isPending || criteria.length === 0}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Изберете автоматичен критерий" />
              </SelectTrigger>
              <SelectContent>
                {criteria.map((criterion) => (
                  <SelectItem key={criterion.key} value={criterion.key}>
                    {criterion.categoryName} — {criterion.criterionName} (до{" "}
                    {criterion.maxPoints} т.)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {criteria.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Събитието няма автоматични критерии.
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <ColumnSelect
              label="Id column"
              headers={csv?.headers ?? []}
              value={idColumn}
              onChange={setIdColumn}
              disabled={importScores.isPending}
            />
            <ColumnSelect
              label="Score column"
              headers={csv?.headers ?? []}
              value={scoreColumn}
              onChange={setScoreColumn}
              disabled={importScores.isPending}
            />
          </div>

          {localError && (
            <p role="alert" className="text-sm text-destructive">
              {localError}
            </p>
          )}

          {result && (
            <div className="rounded-md border p-3 text-sm">
              <p className="font-medium">
                Успешно записани оценки: {result.written}
              </p>
              {result.unmatchedIds.length > 0 ? (
                <div className="mt-2 space-y-1">
                  <p className="font-medium text-amber-700 dark:text-amber-400">
                    Неразпознати идентификатори ({result.unmatchedIds.length}):
                  </p>
                  <div className="max-h-36 overflow-y-auto rounded bg-muted p-2 font-mono text-xs">
                    {result.unmatchedIds.join(", ")}
                  </div>
                </div>
              ) : (
                <p className="mt-1 text-muted-foreground">
                  Всички редове съвпадат с регистрации.
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={importScores.isPending}
            onClick={() => setOpen(false)}
          >
            Затвори
          </Button>
          <Button
            type="button"
            disabled={
              importScores.isPending ||
              !csv ||
              !criterionKey ||
              idColumn === "" ||
              scoreColumn === ""
            }
            onClick={() => void submit()}
          >
            {importScores.isPending ? "Импортиране…" : "Импортирай"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ColumnSelect({
  label,
  headers,
  value,
  onChange,
  disabled,
}: {
  label: string;
  headers: string[];
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Select
        value={value}
        onValueChange={onChange}
        disabled={disabled || headers.length === 0}
      >
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Изберете колона" />
        </SelectTrigger>
        <SelectContent>
          {headers.map((header, index) => (
            <SelectItem key={`${header}:${index}`} value={String(index)}>
              {header || `Колона ${index + 1}`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
