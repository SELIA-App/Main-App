import { useEffect, useMemo, useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import {
  useImportAutomaticScores,
  usePreviewAutomaticScores,
} from "@/application/scoringAdmin";
import type {
  CategoryDto,
  ImportAutomaticScoresInput,
  ImportScoresCheck,
  ImportScoresErrorKind,
  ImportScoresIssue,
  ImportScoresWarningKind,
} from "@/core/entities";
import { parseCsv, type ParsedCsv } from "@/lib/csv";
import { cn } from "@/lib/utils";
import { formatPoints } from "@/ui/lib/scoringBoard";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/ui/components/ui/tooltip";

export const IMPORT_AUTOMATIC_POINTS_TITLE = "Вмъкване на автоматични точки";

/** Up to this many participants an issue lists them; past it, only the count. */
const MAX_LISTED = 5;

const GROUP_CATEGORY_HINT =
  "Точките в групови категории не могат да се вмъкват от файл.";

interface AutomaticCriterionOption {
  key: string;
  categoryId: string;
  categoryName: string;
  criterionName: string;
  maxPoints: number;
  isGroup: boolean;
}

const ERROR_LABELS: Record<ImportScoresErrorKind, string> = {
  duplicateCode: "Кодове, които са повече от веднъж във файла",
  invalidRow: "Редове без код или с невалидни точки",
  tooManyDecimals: "Точки с повече от два знака след запетаята",
  unknownCode: "Непознати кодове",
  inSeveralCategories: "Участници в повече от една отметната категория",
  inactive: "Отказани регистрации",
  notComing: "Отбелязани „Няма да дойде“",
  aboveMax: "Точки над максимума на критерия",
};

const WARNING_LABELS: Record<ImportScoresWarningKind, string> = {
  notInPickedCategories:
    "Не са в отметнатите категории и няма да бъдат вмъкнати",
  missingFromFile: "Няма ги във файла; точките им остават същите",
};

/** Kinds whose items are file line numbers, not participant codes. */
const LINE_KINDS = new Set<string>(["invalidRow", "tooManyDecimals"]);

const keyOf = (categoryId: string, criterionName: string) =>
  `${categoryId}\u0000${criterionName}`;

/** The first automatic criterion of every individual category. */
function defaultSelection(options: AutomaticCriterionOption[]): Set<string> {
  const picked = new Map<string, string>();
  for (const option of options) {
    if (!option.isGroup && !picked.has(option.categoryId)) {
      picked.set(option.categoryId, option.key);
    }
  }
  return new Set(picked.values());
}

/** A header that names the column, or the fallback index. */
function findColumn(headers: string[], pattern: RegExp, fallback: string) {
  const index = headers.findIndex((header) => pattern.test(header));
  return index >= 0 ? String(index) : fallback;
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
  const options = useMemo<AutomaticCriterionOption[]>(
    () =>
      categories.flatMap((category) =>
        (category.criteria ?? []).flatMap((criterion) =>
          criterion.computed
            ? [
                {
                  key: keyOf(category.id, criterion.label),
                  categoryId: category.id,
                  categoryName: category.name,
                  criterionName: criterion.label,
                  maxPoints: criterion.maxPoints,
                  isGroup: category.isGroup,
                },
              ]
            : [],
        ),
      ),
    [categories],
  );
  const [selected, setSelected] = useState<Set<string>>(() =>
    defaultSelection(options),
  );
  const [csv, setCsv] = useState<ParsedCsv | null>(null);
  const [fileName, setFileName] = useState("");
  const [codeColumn, setCodeColumn] = useState("");
  const [pointsColumn, setPointsColumn] = useState("");
  const [fileError, setFileError] = useState<string>();
  const [check, setCheck] = useState<ImportScoresCheck>();
  const [checkError, setCheckError] = useState<string>();
  const [written, setWritten] = useState<number>();
  const preview = usePreviewAutomaticScores(eventId);
  const importScores = useImportAutomaticScores(eventId);
  const checkRun = useRef(0);

  // Every time the dialog opens, all individual categories start picked; a
  // refetch that leaves the criteria as they were keeps the picks.
  const optionsSignature = options
    .map((option) => `${option.key}\u0000${option.isGroup}`)
    .join("\u0001");
  const optionsRef = useRef(options);
  optionsRef.current = options;
  useEffect(() => {
    if (open) setSelected(defaultSelection(optionsRef.current));
  }, [open, optionsSignature]);

  const input = useMemo<ImportAutomaticScoresInput | null>(() => {
    if (!csv || codeColumn === "" || pointsColumn === "") return null;
    const criteria = options
      .filter((option) => selected.has(option.key))
      .map(({ categoryId, criterionName }) => ({ categoryId, criterionName }));
    if (criteria.length === 0) return null;
    const codeIndex = Number(codeColumn);
    const pointsIndex = Number(pointsColumn);
    return {
      criteria,
      rows: csv.rows.map((row) => ({
        code: row[codeIndex] ?? "",
        points: row[pointsIndex] ?? "",
      })),
    };
  }, [csv, codeColumn, pointsColumn, options, selected]);

  // The check runs again on every change; only the latest answer counts.
  const runPreview = preview.mutateAsync;
  useEffect(() => {
    const run = ++checkRun.current;
    setCheck(undefined);
    setCheckError(undefined);
    if (!input) return;
    runPreview(input).then(
      (result) => {
        if (run === checkRun.current) setCheck(result);
      },
      (error: unknown) => {
        if (run === checkRun.current) {
          setCheckError(
            error instanceof Error
              ? error.message
              : "Проверката на файла е неуспешна.",
          );
        }
      },
    );
  }, [input, runPreview]);

  const reset = () => {
    checkRun.current += 1;
    setCsv(null);
    setFileName("");
    setCodeColumn("");
    setPointsColumn("");
    setFileError(undefined);
    setCheck(undefined);
    setCheckError(undefined);
    setWritten(undefined);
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
      const parsed = parseCsv(await file.text(), "auto");
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setFileError("Файлът няма заглавен ред или редове с данни.");
        return;
      }
      setCsv(parsed);
      setFileName(file.name);
      setCodeColumn(findColumn(parsed.headers, /^(код|id)$/i, "0"));
      setPointsColumn(findColumn(parsed.headers, /^получени точки$/i, ""));
    } catch {
      setFileError("Файлът не може да бъде прочетен.");
    }
  };

  const toggle = (option: AutomaticCriterionOption, checked: boolean) => {
    setWritten(undefined);
    setSelected((current) => {
      const next = new Set(current);
      // At most one criterion per category: picking one drops the other.
      for (const other of options) {
        if (other.categoryId === option.categoryId) next.delete(other.key);
      }
      if (checked) next.add(option.key);
      return next;
    });
  };

  const toWrite = check?.categories.reduce((sum, c) => sum + c.toWrite, 0) ?? 0;
  const canImport =
    !!input &&
    !!check &&
    check.errors.length === 0 &&
    toWrite > 0 &&
    !importScores.isPending &&
    written === undefined;

  const submit = async () => {
    if (!input || !canImport) return;
    try {
      const result = await importScores.mutateAsync(input);
      setWritten(result.written);
      toast.success(`Вмъкнати точки: ${result.written}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Вмъкването е неуспешно.",
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{IMPORT_AUTOMATIC_POINTS_TITLE}</DialogTitle>
          <DialogDescription>
            Файлът се прочита на вашия компютър. Изпращат се само колоните с
            кода и точките.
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
            <Label>Автоматични критерии</Label>
            {options.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Събитието няма автоматични критерии.
              </p>
            ) : (
              <ul className="max-h-56 space-y-1 overflow-y-auto rounded-md border p-2">
                {options.map((option) => (
                  <CriterionRow
                    key={option.key}
                    option={option}
                    checked={selected.has(option.key)}
                    disabled={importScores.isPending}
                    onChange={(checked) => toggle(option, checked)}
                  />
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">
              Във всяка категория може да е отметнат само един критерий. Всеки
              ред от файла отива в отметнатия критерий от категорията на
              участника.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <ColumnSelect
              label="Колона с код"
              headers={csv?.headers ?? []}
              value={codeColumn}
              onChange={(value) => {
                setWritten(undefined);
                setCodeColumn(value);
              }}
              disabled={importScores.isPending}
            />
            <ColumnSelect
              label="Колона с точки"
              headers={csv?.headers ?? []}
              value={pointsColumn}
              onChange={(value) => {
                setWritten(undefined);
                setPointsColumn(value);
              }}
              disabled={importScores.isPending}
            />
          </div>

          {fileError && (
            <p role="alert" className="text-sm text-destructive">
              {fileError}
            </p>
          )}
          {checkError && (
            <p role="alert" className="text-sm text-destructive">
              {checkError}
            </p>
          )}
          {input && !check && !checkError && (
            <p className="text-sm text-muted-foreground">Проверка на файла…</p>
          )}

          {check && (
            <CheckSummary check={check} written={written} />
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
            disabled={!canImport}
            onClick={() => void submit()}
          >
            {importScores.isPending ? "Вмъкване…" : "Вмъкни"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CriterionRow({
  option,
  checked,
  disabled,
  onChange,
}: {
  option: AutomaticCriterionOption;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = `import-criterion-${option.key.replace(/\W/g, "-")}`;
  return (
    <li
      className={cn(
        "flex items-center gap-2 rounded px-1 py-1 text-sm",
        option.isGroup && "text-muted-foreground",
      )}
    >
      <Checkbox
        id={id}
        checked={checked && !option.isGroup}
        disabled={disabled || option.isGroup}
        onCheckedChange={(value) => onChange(value === true)}
      />
      <label htmlFor={id} className="flex-1">
        <span className="font-medium">{option.categoryName}</span> —{" "}
        {option.criterionName}{" "}
        <span className="tabular-nums text-muted-foreground">
          (до {formatPoints(option.maxPoints)} т.)
        </span>
      </label>
      {option.isGroup && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              role="img"
              tabIndex={0}
              aria-label={GROUP_CATEGORY_HINT}
              className="inline-flex shrink-0 text-warning"
            >
              <TriangleAlert className="size-4" aria-hidden />
            </span>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            {GROUP_CATEGORY_HINT}
          </TooltipContent>
        </Tooltip>
      )}
    </li>
  );
}

function CheckSummary({
  check,
  written,
}: {
  check: ImportScoresCheck;
  written: number | undefined;
}) {
  return (
    <div
      className={cn(
        "space-y-3 rounded-md border p-3 text-sm",
        (check.errors.length > 0 || check.warnings.length > 0) &&
          "border-warning/40 bg-warning/10",
      )}
    >
      {written !== undefined ? (
        <p className="font-medium">Вмъкнати точки: {written}</p>
      ) : (
        <ul className="space-y-1">
          {check.categories.map((category) => (
            <li key={category.categoryId}>
              <span className="font-medium">
                {category.categoryName} — {category.criterionName}:
              </span>{" "}
              ще бъдат записани {category.toWrite}
              {category.overwrites > 0 &&
                `, от тях ${category.overwrites} ще презапишат съществуващи точки`}
            </li>
          ))}
        </ul>
      )}

      {check.errors.length > 0 && (
        <IssueList
          title="Грешки — поправете файла, за да може да се вмъкне"
          tone="error"
          issues={check.errors}
          labels={ERROR_LABELS}
        />
      )}
      {check.warnings.length > 0 && (
        <IssueList
          title="Предупреждения"
          tone="warning"
          issues={check.warnings}
          labels={WARNING_LABELS}
        />
      )}
    </div>
  );
}

function IssueList<K extends string>({
  title,
  tone,
  issues,
  labels,
}: {
  title: string;
  tone: "error" | "warning";
  issues: ImportScoresIssue<K>[];
  labels: Record<K, string>;
}) {
  return (
    <div className="space-y-1" role={tone === "error" ? "alert" : undefined}>
      <p
        className={cn(
          "font-medium",
          tone === "error"
            ? "text-destructive"
            : "text-amber-700 dark:text-amber-400",
        )}
      >
        {title}
      </p>
      <ul className="space-y-1">
        {issues.map((issue) => (
          <li key={`${issue.kind}:${issue.categoryId ?? ""}`}>
            {issue.categoryName && (
              <span className="font-medium">{issue.categoryName}: </span>
            )}
            {issueText(labels[issue.kind], issue)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** „Label (3): a, b, c“, or just „Label: 12“ past {@link MAX_LISTED}. */
function issueText(label: string, issue: ImportScoresIssue<string>) {
  const count = issue.items.length;
  if (count > MAX_LISTED) return `${label}: ${count}`;
  const items = issue.items.join(", ");
  return LINE_KINDS.has(issue.kind)
    ? `${label} (${count}): ${count === 1 ? "ред" : "редове"} ${items}`
    : `${label} (${count}): ${items}`;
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
