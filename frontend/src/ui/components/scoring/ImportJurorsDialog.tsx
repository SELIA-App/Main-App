import { useMemo, useState } from "react";
import { Download, FileUp, X } from "lucide-react";
import { toast } from "sonner";
import { useSubcategories } from "@/application/categories";
import {
  useAssignJury,
  useImportJurors,
  usePreviewJurorImport,
} from "@/application/scoringAdmin";
import type {
  CreateJuryAssignmentInput,
  ExistingAccount,
  JurorImportPreviewRow,
  JurorImportResult,
  JurorImportRow,
  JuryAssignmentDto,
  NewAccountInput,
} from "@/core/entities";
import { parseCsv } from "@/lib/csv";
import {
  JUROR_CSV_HEADERS,
  JUROR_PASSWORD_HEADERS,
  jurorRowsFromCsv,
  passwordRows,
} from "@/lib/jurorImport";
import { displayPhone } from "@/lib/newAccount";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { Badge } from "@/ui/components/ui/badge";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/ui/components/ui/table";
import { downloadCsv, toCsv } from "@/ui/lib/csv";

const ALL = "__all__";
const ALL_GROUPS = "Всички възрастови групи";

const errMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Възникна неочаквана грешка";

type Stage =
  | { step: "file" }
  | { step: "preview"; rows: { typed: JurorImportRow; verdict: JurorImportPreviewRow }[] }
  | { step: "assign"; result: JurorImportResult; typed: NewAccountInput[] };

/** An assignment chosen in the dialog, not yet saved. */
type Planned = CreateJuryAssignmentInput & { key: string };

const keyOf = (a: CreateJuryAssignmentInput) =>
  [a.jurySubject, a.categoryId, a.subcategoryId ?? "", a.phaseId ?? ""].join("|");

/**
 * Many jurors at once from a CSV: the file is checked first (who gets a new
 * profile, who already has one, which rows are skipped), then the profiles
 * are made and everyone gets the juror's role. The new passwords are offered
 * once as a file; then everyone added can be given their assignments.
 */
export function ImportJurorsDialog({
  open,
  onOpenChange,
  eventId,
  categories,
  phases,
  assignments,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  categories: { id: string; name: string }[];
  phases: { id: string; name: string }[];
  /** The event's assignments so far, shown next to the new ones. */
  assignments: JuryAssignmentDto[];
}) {
  const preview = usePreviewJurorImport();
  const importJurors = useImportJurors();
  const assign = useAssignJury(eventId);

  const [stage, setStage] = useState<Stage>({ step: "file" });
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState<string>();
  const [downloaded, setDownloaded] = useState(false);
  const [planned, setPlanned] = useState<Planned[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState(ALL);
  const [phaseId, setPhaseId] = useState(ALL);
  const [confirmClose, setConfirmClose] = useState(false);
  const subcategories = useSubcategories(categoryId || undefined);

  const pending = preview.isPending || importJurors.isPending || assign.isPending;

  const reset = () => {
    setStage({ step: "file" });
    setFileName("");
    setFileError(undefined);
    setDownloaded(false);
    setPlanned([]);
    setSelected(new Set());
    setCategoryId("");
    setSubcategoryId(ALL);
    setPhaseId(ALL);
  };
  const close = () => {
    reset();
    onOpenChange(false);
  };

  const unsavedPasswords =
    stage.step === "assign" && stage.result.created.length > 0 && !downloaded;
  /** Asks first when the passwords or the chosen assignments would be lost. */
  const requestClose = () => {
    if (pending) return;
    if (unsavedPasswords || planned.length > 0) setConfirmClose(true);
    else close();
  };

  const loadFile = async (file: File | undefined) => {
    setFileError(undefined);
    if (!file) return;
    setFileName(file.name);
    let read;
    try {
      read = jurorRowsFromCsv(parseCsv(await file.text(), "auto"));
    } catch {
      setFileError("Файлът не може да бъде прочетен.");
      return;
    }
    if ("error" in read) {
      setFileError(read.error);
      return;
    }
    const { rows } = read;
    try {
      const verdicts = await preview.mutateAsync(rows);
      setStage({
        step: "preview",
        rows: rows.map((typed, i) => ({ typed, verdict: verdicts[i]! })),
      });
    } catch (e) {
      setFileError(errMessage(e));
    }
  };

  const runImport = async () => {
    if (stage.step !== "preview") return;
    const create = stage.rows.flatMap(({ verdict }) =>
      verdict.status === "new" ? [verdict.account] : [],
    );
    const existing = stage.rows.flatMap(({ verdict }) =>
      verdict.status === "existing" ? [verdict.account.subject] : [],
    );
    try {
      const result = await importJurors.mutateAsync({ create, existing });
      setStage({ step: "assign", result, typed: create });
      setSelected(
        new Set([...result.created, ...result.existing].map((a) => a.subject)),
      );
    } catch (e) {
      toast.error(errMessage(e));
    }
  };

  const people: ExistingAccount[] =
    stage.step === "assign" ? [...stage.result.created, ...stage.result.existing] : [];

  const saved = useMemo(() => new Set(assignments.map(keyOf)), [assignments]);

  const addToSelected = () => {
    if (!categoryId) return;
    const scope = {
      categoryId,
      subcategoryId: subcategoryId === ALL ? null : subcategoryId,
      phaseId: phaseId === ALL ? null : phaseId,
    };
    setPlanned((current) => {
      const taken = new Set([...saved, ...current.map((p) => p.key)]);
      const added = [...selected].flatMap((jurySubject) => {
        const assignment = { ...scope, jurySubject };
        const key = keyOf(assignment);
        if (taken.has(key)) return [];
        taken.add(key);
        return [{ ...assignment, key }];
      });
      return [...current, ...added];
    });
  };

  const saveAssignments = async () => {
    try {
      await assign.mutateAsync(
        planned.map(({ key: _key, ...assignment }) => assignment),
      );
      toast.success("Разпределенията са запазени");
      setPlanned([]);
    } catch (e) {
      toast.error(errMessage(e));
    }
  };

  const downloadPasswords = () => {
    if (stage.step !== "assign") return;
    downloadCsv(
      "пароли-жури.csv",
      toCsv(JUROR_PASSWORD_HEADERS, passwordRows(stage.result.created, stage.typed)),
    );
    setDownloaded(true);
  };

  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? "Категория";
  const phaseName = (id: string | null) =>
    id ? (phases.find((p) => p.id === id)?.name ?? "етап") : "Всички етапи";

  const counts =
    stage.step === "preview"
      ? {
          new: stage.rows.filter((r) => r.verdict.status === "new").length,
          existing: stage.rows.filter((r) => r.verdict.status === "existing").length,
          error: stage.rows.filter((r) => r.verdict.status === "error").length,
        }
      : null;

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : requestClose())}>
        <DialogContent
          className="sm:max-w-4xl"
          onInteractOutside={(e) => stage.step !== "file" && e.preventDefault()}
          onEscapeKeyDown={(e) => {
            if (stage.step === "file") return;
            e.preventDefault();
            requestClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>Добавяне на много членове на журито</DialogTitle>
            <DialogDescription>
              {stage.step === "file"
                ? `CSV файл с колони ${JUROR_CSV_HEADERS.join(", ")}. За човек, който вече има профил, стига имейл или телефон.`
                : stage.step === "preview"
                  ? "Проверете какво ще стане с всеки ред. Редовете с грешка се пропускат."
                  : "Всички получиха роля „Жури“. Разпределете ги към категориите, които ще оценяват."}
            </DialogDescription>
          </DialogHeader>

          {stage.step === "file" ? (
            <div className="space-y-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => downloadCsv("жури-шаблон.csv", toCsv(JUROR_CSV_HEADERS, []))}
              >
                <Download /> Изтегли шаблон
              </Button>
              <div className="space-y-2">
                <Label htmlFor="juror-import-file">CSV файл</Label>
                <Input
                  id="juror-import-file"
                  type="file"
                  accept=".csv,text/csv"
                  disabled={preview.isPending}
                  onChange={(event) => {
                    void loadFile(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                {preview.isPending ? (
                  <p className="text-xs text-muted-foreground">Проверка на {fileName}…</p>
                ) : null}
              </div>
              {fileError ? (
                <p role="alert" className="text-sm text-destructive">
                  {fileError}
                </p>
              ) : null}
            </div>
          ) : null}

          {stage.step === "preview" && counts ? (
            <div className="min-w-0 space-y-3">
              <p className="text-sm">
                {fileName}: нови профили — <strong>{counts.new}</strong>, съществуващи —{" "}
                <strong>{counts.existing}</strong>, пропуснати — <strong>{counts.error}</strong>
              </p>
              <div className="max-h-[50vh] overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">Ред</TableHead>
                      <TableHead>Име</TableHead>
                      <TableHead>Имейл</TableHead>
                      <TableHead>Телефон</TableHead>
                      <TableHead>Какво ще стане</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stage.rows.map(({ typed, verdict }, i) => (
                      <TableRow key={i}>
                        <TableCell className="tabular-nums text-muted-foreground">{i + 1}</TableCell>
                        <TableCell>
                          {verdict.status === "existing"
                            ? verdict.account.name
                            : [typed.givenName, typed.familyName].filter(Boolean).join(" ")}
                        </TableCell>
                        <TableCell className="break-all">
                          {verdict.status === "existing" ? verdict.account.email : typed.email}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {verdict.status === "existing"
                            ? displayPhone(verdict.account.phone)
                            : typed.phone}
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <VerdictBadge verdict={verdict} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          ) : null}

          {stage.step === "assign" ? (
            <div className="min-w-0 space-y-4">
              <p className="text-sm">
                Нови профили — <strong>{stage.result.created.length}</strong>, съществуващи —{" "}
                <strong>{stage.result.existing.length}</strong>
              </p>

              {stage.result.failed.length > 0 ? (
                <div
                  role="alert"
                  className="space-y-1 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
                >
                  <p className="font-medium text-destructive">Не минаха:</p>
                  <ul className="list-disc space-y-0.5 pl-5">
                    {stage.result.failed.map((f, i) => (
                      <li key={i}>
                        {f.who} — {f.message}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {stage.result.created.length > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/40 p-3 text-sm">
                  <p>
                    Паролите на новите профили се показват само сега. Изтеглете ги и ги
                    предайте на хората.
                  </p>
                  <Button onClick={downloadPasswords} variant={downloaded ? "outline" : "default"}>
                    <Download /> {downloaded ? "Изтегли паролите отново" : "Изтегли паролите"}
                  </Button>
                </div>
              ) : null}

              {people.length > 0 ? (
                <>
                  <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
                    <Field label="Категория">
                      <Select
                        value={categoryId}
                        onValueChange={(v) => {
                          setCategoryId(v);
                          setSubcategoryId(ALL);
                        }}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Избери категория" />
                        </SelectTrigger>
                        <SelectContent>
                          {categories.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label="Възрастова група">
                      <Select
                        value={subcategoryId}
                        onValueChange={setSubcategoryId}
                        disabled={!categoryId}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={ALL}>{ALL_GROUPS}</SelectItem>
                          {(subcategories.data ?? []).map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label="Етап">
                      <Select value={phaseId} onValueChange={setPhaseId}>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={ALL}>Всички етапи</SelectItem>
                          {phases.map((phase) => (
                            <SelectItem key={phase.id} value={phase.id}>
                              {phase.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Button
                      onClick={addToSelected}
                      disabled={!categoryId || selected.size === 0}
                    >
                      Добави на избраните ({selected.size})
                    </Button>
                  </div>

                  <div className="max-h-[40vh] overflow-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-10">
                            <Checkbox
                              aria-label="Избери всички"
                              checked={
                                selected.size === people.length
                                  ? true
                                  : selected.size > 0
                                    ? "indeterminate"
                                    : false
                              }
                              onCheckedChange={(checked) =>
                                setSelected(
                                  checked === true
                                    ? new Set(people.map((p) => p.subject))
                                    : new Set(),
                                )
                              }
                            />
                          </TableHead>
                          <TableHead>Член на журито</TableHead>
                          <TableHead>Разпределения</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {people.map((person) => (
                          <TableRow key={person.subject}>
                            <TableCell className="align-top">
                              <Checkbox
                                aria-label={`Избери ${person.name ?? person.email ?? ""}`}
                                checked={selected.has(person.subject)}
                                onCheckedChange={(checked) =>
                                  setSelected((current) => {
                                    const next = new Set(current);
                                    if (checked === true) next.add(person.subject);
                                    else next.delete(person.subject);
                                    return next;
                                  })
                                }
                              />
                            </TableCell>
                            <TableCell className="w-56 align-top">
                              <div className="font-medium">{person.name}</div>
                              <div className="text-xs break-all text-muted-foreground">
                                {person.email ?? displayPhone(person.phone)}
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-normal">
                              <div className="flex flex-wrap gap-1.5">
                                {assignments
                                  .filter((a) => a.jurySubject === person.subject)
                                  .map((a) => (
                                    <ScopeChip
                                      key={a.id}
                                      assignment={a}
                                      categoryName={categoryName(a.categoryId)}
                                      phaseName={phaseName}
                                    />
                                  ))}
                                {planned
                                  .filter((p) => p.jurySubject === person.subject)
                                  .map((p) => (
                                    <ScopeChip
                                      key={p.key}
                                      assignment={p}
                                      categoryName={categoryName(p.categoryId)}
                                      phaseName={phaseName}
                                      onRemove={() =>
                                        setPlanned((current) =>
                                          current.filter((c) => c.key !== p.key),
                                        )
                                      }
                                    />
                                  ))}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              ) : null}
            </div>
          ) : null}

          <DialogFooter>
            {stage.step === "preview" ? (
              <>
                <Button variant="outline" onClick={reset} disabled={pending}>
                  <FileUp /> Друг файл
                </Button>
                <Button
                  onClick={() => void runImport()}
                  disabled={pending || (counts?.new ?? 0) + (counts?.existing ?? 0) === 0}
                >
                  {importJurors.isPending
                    ? "Създаване…"
                    : `Създай и добави (${(counts?.new ?? 0) + (counts?.existing ?? 0)})`}
                </Button>
              </>
            ) : stage.step === "assign" ? (
              <>
                <Button variant="outline" onClick={requestClose} disabled={pending}>
                  Готово
                </Button>
                <Button
                  onClick={() => void saveAssignments()}
                  disabled={pending || planned.length === 0}
                >
                  {assign.isPending
                    ? "Запазване…"
                    : `Запази разпределенията (${planned.length})`}
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={requestClose}>
                Затвори
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Да се затвори ли?"
        description={[
          unsavedPasswords ? "Паролите на новите профили не са изтеглени и няма да могат да се видят отново." : null,
          planned.length > 0 ? `${planned.length} разпределения не са запазени.` : null,
        ]
          .filter(Boolean)
          .join(" ")}
        confirmLabel="Затвори"
        onConfirm={() => {
          setConfirmClose(false);
          close();
        }}
      />
    </>
  );
}

function VerdictBadge({ verdict }: { verdict: JurorImportPreviewRow }) {
  if (verdict.status === "new") return <Badge variant="success">Нов профил</Badge>;
  if (verdict.status === "existing") {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <Badge variant="neutral">Съществуващ профил</Badge>
        {verdict.isJuror ? null : (
          <span className="text-xs text-muted-foreground">ще получи роля „Жури“</span>
        )}
      </span>
    );
  }
  return <Badge variant="destructive-outline" className="whitespace-normal">{verdict.message}</Badge>;
}

/** „Категория · Група · Етап“; with ✕ only for one not yet saved. */
function ScopeChip({
  assignment: a,
  categoryName,
  phaseName,
  onRemove,
}: {
  assignment: CreateJuryAssignmentInput;
  categoryName: string;
  phaseName: (id: string | null) => string;
  onRemove?: () => void;
}) {
  // Shared cache per category, so each category is read once.
  const subcategories = useSubcategories(a.subcategoryId ? a.categoryId : undefined);
  const group = a.subcategoryId
    ? (subcategories.data?.find((s) => s.id === a.subcategoryId)?.name ?? "възрастова група")
    : ALL_GROUPS;
  const label = `${categoryName} · ${group} · ${phaseName(a.phaseId)}`;
  if (!onRemove) {
    return (
      <span
        className="inline-flex items-center rounded-md border border-dashed px-2 py-1 text-sm text-muted-foreground"
        title="Вече е разпределен"
      >
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-md border bg-background py-0.5 pr-0.5 pl-2 text-sm">
      <span className="min-w-0 break-words">{label}</span>
      <Button
        variant="ghost"
        size="icon"
        className="size-7 shrink-0"
        onClick={onRemove}
        aria-label={`Махни: ${label}`}
      >
        <X className="size-3.5 text-destructive" />
      </Button>
    </span>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
