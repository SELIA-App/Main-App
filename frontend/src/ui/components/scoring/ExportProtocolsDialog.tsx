import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Loader2,
  Minus,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import {
  useDownloadSampleProtocolTemplate,
  useExportProtocols,
  useProtocolWarnings,
} from "@/application/protocols";
import type { ProtocolScopeWarnings } from "@/core/entities";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/ui/components/ui/dialog";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import { downloadBlob } from "@/ui/lib/download";
import {
  checkState,
  initialSelection,
  isExportable,
  protocolTree,
  scopeKey,
  selectedScopes,
  setChecked,
  warningLines,
  type CheckState,
  type ProtocolSelection,
} from "@/ui/lib/protocolSelection";

const DEFAULT_ABSENT_TEXT = "не се явил";

/** „Експорт на протоколи“: the template, the text for absentees, what to export, the warnings. */
export function ExportProtocolsDialog({ eventId }: { eventId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Download /> Експорт на протоколи
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {/* Mounted only while open, so every opening starts fresh. */}
        {open ? <ExportProtocolsForm eventId={eventId} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ExportProtocolsForm({ eventId, onDone }: { eventId: string; onDone: () => void }) {
  const warningsQuery = useProtocolWarnings(eventId, true);
  const warnings = useMemo(() => warningsQuery.data ?? [], [warningsQuery.data]);
  const tree = useMemo(() => protocolTree(warnings), [warnings]);

  const [file, setFile] = useState<File | null>(null);
  const [absentText, setAbsentText] = useState(DEFAULT_ABSENT_TEXT);
  const [selection, setSelection] = useState<ProtocolSelection>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [error, setError] = useState<{ message: string; issues: string[] } | null>(null);

  // Everything ticked once the list arrives.
  useEffect(() => {
    if (warningsQuery.data) setSelection(initialSelection(warningsQuery.data));
  }, [warningsQuery.data]);

  const exportMutation = useExportProtocols(eventId);
  const sampleMutation = useDownloadSampleProtocolTemplate();

  const scopes = selectedScopes(warnings, selection);
  const lines = warningLines(warnings, selection);
  const canExport = file !== null && scopes.length > 0 && absentText.trim() !== "";

  const toggleExpanded = (categoryId: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(categoryId)) next.add(categoryId);
      return next;
    });

  const downloadSample = async () => {
    try {
      downloadBlob(await sampleMutation.mutateAsync(), "примерен-шаблон-протоколи.xlsx");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Шаблонът не можа да бъде изтеглен");
    }
  };

  const submit = async () => {
    if (!file) return;
    setError(null);
    try {
      const result = await exportMutation.mutateAsync({
        template: file,
        options: { absentText: absentText.trim(), scopes },
      });
      downloadBlob(result.blob, result.filename);
      toast.success("Протоколите бяха изтеглени");
      onDone();
    } catch (e) {
      const issues = (e as { issues?: unknown }).issues;
      setError({
        message: e instanceof Error ? e.message : "Протоколите не можаха да бъдат изготвени",
        issues: Array.isArray(issues) ? issues.map(String) : [],
      });
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Експорт на протоколи</DialogTitle>
        <DialogDescription>
          Изберете Excel шаблон с листове „Публичен“, „Общ“ и „Жури“. Резултатите се попълват в
          него, а шаблонът не се запазва.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="protocol-template">Шаблон (.xlsx)</Label>
          <Input
            id="protocol-template"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <Button
            type="button"
            variant="link"
            className="h-auto p-0"
            onClick={downloadSample}
            disabled={sampleMutation.isPending}
          >
            Свали примерен шаблон
          </Button>
        </div>

        <div className="space-y-2">
          <Label htmlFor="protocol-absent">Текст за неявилите се</Label>
          <Input
            id="protocol-absent"
            value={absentText}
            maxLength={100}
            onChange={(e) => setAbsentText(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label>Какво да се включи</Label>
          {warningsQuery.isLoading ? (
            <div
              className="flex h-32 items-center justify-center gap-2 rounded-md border text-sm text-muted-foreground"
              role="status"
            >
              <Loader2 className="size-4 animate-spin" />
              Проверка за проблеми…
            </div>
          ) : warningsQuery.isError ? (
            <p className="text-sm text-destructive">
              {warningsQuery.error instanceof Error
                ? warningsQuery.error.message
                : "Списъкът не можа да бъде зареден"}
            </p>
          ) : tree.length === 0 ? (
            <p className="text-sm text-muted-foreground">Няма категории за експорт.</p>
          ) : (
            <>
            <div className="flex flex-wrap gap-2">
              {KIND_CHIPS.map(({ kind, label }) => {
                const state = checkState(warnings, selection, kind);
                return (
                  <KindChip
                    key={kind}
                    label={label}
                    state={state}
                    onClick={() => setSelection(setChecked(selection, warnings, state !== true, kind))}
                  />
                );
              })}
            </div>
            <ul className="divide-y rounded-md border">
              {tree.map((node) => {
                const isOpen = expanded.has(node.categoryId);
                return (
                  <li key={node.categoryId} className="p-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="inline-flex size-6 items-center justify-center rounded hover:bg-muted"
                        aria-label={isOpen ? "Скрий" : "Покажи"}
                        aria-expanded={isOpen}
                        onClick={() => toggleExpanded(node.categoryId)}
                      >
                        {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                      </button>
                      <Checkbox
                        id={`cat-${node.categoryId}`}
                        checked={checkState(node.entries, selection)}
                        disabled={!node.entries.some(isExportable)}
                        onCheckedChange={(v) =>
                          setSelection((s) => setChecked(s, node.entries, v === true))
                        }
                      />
                      <Label htmlFor={`cat-${node.categoryId}`} className="font-medium">
                        {node.categoryName}
                      </Label>
                      {!node.entries.some(isExportable) ? (
                        <span className="text-xs text-muted-foreground">Няма участници</span>
                      ) : null}
                    </div>
                    {isOpen ? (
                      <div className="mt-2 space-y-2 pl-8">
                        {node.entries.map((w) => (
                          <EntryRows
                            key={scopeKey(w)}
                            entry={w}
                            selection={selection}
                            onChange={setSelection}
                          />
                        ))}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            </>
          )}
        </div>

        {lines.length > 0 ? (
          <div
            className="space-y-1 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm"
            role="status"
          >
            <p className="flex items-center gap-2 font-medium">
              <TriangleAlert className="size-4 text-warning" /> Обърнете внимание
            </p>
            <ul className="list-disc space-y-1 pl-6">
              {lines.map((line) => (
                <li key={line.key}>
                  <span className="font-medium">{line.scopeName}:</span>{" "}
                  {line.messages.join("; ")}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {error ? (
          <div className="space-y-1 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
            <p className="font-medium">{error.message}</p>
            {error.issues.length > 0 ? (
              <ul className="list-disc space-y-1 pl-6">
                {error.issues.map((issue, i) => (
                  <li key={i}>{issue}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Отказ
        </Button>
        <Button type="button" onClick={submit} disabled={!canExport || exportMutation.isPending}>
          {exportMutation.isPending ? "Изготвяне…" : "Експорт"}
        </Button>
      </DialogFooter>
    </>
  );
}

/** One age group (or the category itself): its „Публично“ and „Вътрешно“ ticks. */
const KIND_CHIPS = [
  { kind: "public", label: "Публични" },
  { kind: "internal", label: "Вътрешни" },
] as const;

/** Ticks or clears one kind of protocol in every category + age group; some ticked shows a dash. */
function KindChip({
  label,
  state,
  onClick,
}: {
  label: string;
  state: CheckState;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={state === "indeterminate" ? "mixed" : state}
      onClick={onClick}
      className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
        state === true
          ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
          : state === "indeterminate"
            ? "border-primary text-primary hover:bg-primary/10"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      {state === true ? (
        <Check className="size-3.5" />
      ) : state === "indeterminate" ? (
        <Minus className="size-3.5" />
      ) : null}
      {label}
    </button>
  );
}

function EntryRows({
  entry,
  selection,
  onChange,
}: {
  entry: ProtocolScopeWarnings;
  selection: ProtocolSelection;
  onChange: (update: (s: ProtocolSelection) => ProtocolSelection) => void;
}) {
  const key = scopeKey(entry);
  const disabled = !isExportable(entry);
  const row = (kind: "public" | "internal", label: string) => (
    <div className="flex items-center gap-2 pl-6">
      <Checkbox
        id={`${key}-${kind}`}
        checked={checkState([entry], selection, kind) === true}
        disabled={disabled}
        onCheckedChange={(v) =>
          onChange((s) => setChecked(s, [entry], v === true, kind))
        }
      />
      <Label htmlFor={`${key}-${kind}`} className="font-normal">
        {label}
      </Label>
    </div>
  );
  return (
    <div className="space-y-1">
      {entry.subcategoryName ? (
        <p className="text-sm font-medium">
          {entry.subcategoryName}
          {disabled ? (
            <span className="ml-2 text-xs font-normal text-muted-foreground">Няма участници</span>
          ) : null}
        </p>
      ) : null}
      {row("public", "Публично")}
      {row("internal", "Вътрешно")}
    </div>
  );
}
