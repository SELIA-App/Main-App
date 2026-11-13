import { useMemo, useState } from "react";
import { ChevronDown, FileUp, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useSubcategories } from "@/application/categories";
import { useCategories } from "@/application/events";
import { useParticipantRows } from "@/application/registrations";
import {
  useAssignJury,
  useCreateJudge,
  useAssignedJurors,
  useJudges,
  useJuryAssignments,
  usePhases,
  useRemoveJury,
} from "@/application/scoringAdmin";
import { accountDraftFrom } from "@/lib/newAccount";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { NewAccountDialog } from "@/ui/components/NewAccountDialog";
import { ImportJurorsDialog } from "@/ui/components/scoring/ImportJurorsDialog";
import {
  JuryAssignmentsTable,
  JuryGroupingToggle,
  type RegistrationCounts,
} from "@/ui/components/scoring/JuryAssignmentsTable";
import { useJuryGrouping } from "@/ui/hooks/useJuryGrouping";
import { Button } from "@/ui/components/ui/button";
import { Combobox } from "@/ui/components/ui/combobox";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

const ALL = "__all__";

const errMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Възникна неочаквана грешка";

export function JuryPage() {
  const { eventId } = useScopedEvent();
  const judges = useJudges();
  const categories = useCategories(eventId || undefined);
  const assignments = useJuryAssignments(eventId || undefined);
  const assignedJurors = useAssignedJurors(eventId || undefined);
  const phases = usePhases(eventId || undefined);
  const participants = useParticipantRows(eventId || undefined);
  const assign = useAssignJury(eventId);
  const remove = useRemoveJury(eventId);

  const { grouping, setGrouping } = useJuryGrouping();
  const [toRemove, setToRemove] = useState<{ id: string; label: string } | null>(null);
  const [judge, setJudge] = useState("");
  /** The new juror's form, started from what the search was; null when closed. */
  const [creating, setCreating] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  /** On a phone the form is folded until opened; wider screens always show it. */
  const [formOpen, setFormOpen] = useState(false);
  const createJudge = useCreateJudge();
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState(ALL);
  const [phaseId, setPhaseId] = useState(ALL);
  const subcategories = useSubcategories(categoryId || undefined);

  // Assigned jurors whose role was taken away are not among the judges; their
  // names come with the assignments.
  const judgeName = useMemo(() => {
    const map = new Map(
      [...(assignedJurors.data ?? []), ...(judges.data ?? [])].map((j) => [
        j.subject,
        j.name ?? j.email ?? j.username ?? null,
      ]),
    );
    return (subject: string) => map.get(subject) ?? "Неизвестен профил";
  }, [assignedJurors.data, judges.data]);

  const judgeWarning = useMemo(() => {
    const map = new Map(
      (assignedJurors.data ?? []).map((j) => [j.subject, j]),
    );
    return (subject: string) => {
      const juror = map.get(subject);
      if (!juror || juror.isJuror) return null;
      if (!juror.name && !juror.email && !juror.username) {
        return "Профилът не е намерен — може да е изтрит. Този член на журито не може да оценява; премахнете разпределенията му.";
      }
      return "Профилът няма роля „Жури“, затова не може да оценява. Дайте му ролята от „Система → Потребители с роли“ или премахнете разпределенията му.";
    };
  }, [assignedJurors.data]);

  // Confirmed registrations only. Every participation counts in its own
  // category (main and additional), its age group being that participation's;
  // „дошли“ is the Registry's arrival, „няма да дойдат“ the mark that they won't.
  const counts = useMemo(() => {
    const rows = participants.data?.participants;
    if (!rows) return () => null;
    const map = new Map<string, RegistrationCounts>();
    const add = (key: string, arrived: boolean, notComing: boolean) => {
      const entry = map.get(key) ?? { registered: 0, arrived: 0, notComing: 0 };
      entry.registered += 1;
      if (arrived) entry.arrived += 1;
      if (notComing) entry.notComing += 1;
      map.set(key, entry);
    };
    for (const row of rows) {
      if (row.basics.status !== "confirmed") continue;
      const arrived = row.turnIn?.attended ?? false;
      const notComing = row.turnIn?.willAttend === false;
      for (const part of row.turnIn?.participations ?? []) {
        if (!part.categoryId) continue;
        add(part.categoryId, arrived, notComing);
        if (part.subcategoryId) {
          add(`${part.categoryId}/${part.subcategoryId}`, arrived, notComing);
        }
      }
    }
    return (categoryId: string, subcategoryId?: string): RegistrationCounts =>
      map.get(subcategoryId ? `${categoryId}/${subcategoryId}` : categoryId) ?? {
        registered: 0,
        arrived: 0,
        notComing: 0,
      };
  }, [participants.data]);

  const judgeOptions = useMemo(
    () =>
      (judges.data ?? []).map((j) => ({
        value: j.subject,
        label: `${j.name ?? j.username ?? j.subject}${j.email ? ` · ${j.email}` : ""}`,
      })),
    [judges.data],
  );

  const phaseName = useMemo(() => {
    const map = new Map(
      (phases.data ?? []).map((phase) => [phase.id, phase.name]),
    );
    return (id: string | null) =>
      id ? (map.get(id) ?? "етап") : "Всички етапи";
  }, [phases.data]);

  const canAdd = Boolean(judge && categoryId) && !assign.isPending;

  const onAdd = () => {
    assign.mutate(
      [
        {
          jurySubject: judge,
          categoryId,
          subcategoryId: subcategoryId === ALL ? null : subcategoryId,
          phaseId: phaseId === ALL ? null : phaseId,
        },
      ],
      {
        onSuccess: () => {
          toast.success("Членът на журито е разпределен");
          setJudge("");
          setCategoryId("");
          setSubcategoryId(ALL);
          setPhaseId(ALL);
        },
        onError: (e) => toast.error(errMessage(e)),
      },
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Оценяване"
        title="Жури"
        description="Разпределете журито към категориите, възрастовите групи и етапите, които ще оценява."
        actions={
          // Not on a phone: the CSV import is desk work.
          <Button
            variant="outline"
            className="max-sm:hidden"
            onClick={() => setImporting(true)}
          >
            <FileUp /> Добави много от CSV
          </Button>
        }
      />

      <Card>
        <CardHeader className="sm:hidden">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 text-left"
            aria-expanded={formOpen}
            aria-controls="jury-assign-form"
            onClick={() => setFormOpen((open) => !open)}
          >
            <CardTitle className="text-base">Разпредели жури</CardTitle>
            <ChevronDown
              className={`size-4 shrink-0 transition-transform ${formOpen ? "rotate-180" : ""}`}
            />
          </button>
        </CardHeader>
        <CardContent
          id="jury-assign-form"
          className={`${formOpen ? "" : "max-sm:hidden"} grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]`}>
          <Field label="Член на журито">
            <Combobox
              value={judge}
              onChange={setJudge}
              className="w-full"
              popoverClassName="w-80 max-w-[calc(100vw-2rem)]"
              placeholder={judges.isLoading ? "Зареждане…" : "Изберете жури"}
              searchPlaceholder="Търсене на член на журито…"
              options={judgeOptions}
              emptyText="Няма такъв член на журито."
              footer={(search, close) => (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start"
                  onClick={() => {
                    close();
                    setCreating(search);
                  }}
                >
                  <UserPlus /> Няма го? Създай профил
                </Button>
              )}
            />
          </Field>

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
                {(categories.data ?? []).map((c) => (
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
                <SelectItem value={ALL}>Всички възрастови групи</SelectItem>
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
                {(phases.data ?? []).map((phase) => (
                  <SelectItem key={phase.id} value={phase.id}>
                    {phase.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Button onClick={onAdd} disabled={!canAdd}>
            Разпредели
          </Button>
        </CardContent>
      </Card>

      <Card>
        {/* On a phone the grouping toggle goes under the title. */}
        <CardHeader className="max-sm:grid-cols-1!">
          <CardTitle className="text-base">Разпределения</CardTitle>
          <CardAction className="max-sm:col-start-1 max-sm:row-span-1 max-sm:row-start-2 max-sm:justify-self-start">
            <JuryGroupingToggle value={grouping} onChange={setGrouping} />
          </CardAction>
        </CardHeader>
        <CardContent className="p-0">
          {assignments.isLoading ? (
            <Skeleton className="m-6 h-24" />
          ) : (assignments.data ?? []).length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-muted-foreground">
              Все още няма разпределено жури.
            </p>
          ) : (
            <JuryAssignmentsTable
              grouping={grouping}
              assignments={assignments.data ?? []}
              categories={categories.data ?? []}
              judgeName={judgeName}
              judgeWarning={judgeWarning}
              phaseName={phaseName}
              counts={counts}
              onRemove={(id, label) => setToRemove({ id, label })}
            />
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={toRemove !== null}
        onOpenChange={(open) => {
          if (!open) setToRemove(null);
        }}
        title="Да се премахне ли разпределението?"
        description={toRemove ? `${toRemove.label}.` : undefined}
        confirmLabel="Премахни"
        loading={remove.isPending}
        onConfirm={() => {
          if (!toRemove) return;
          remove.mutate(toRemove.id, {
            onError: (e) => toast.error(errMessage(e)),
            onSettled: () => setToRemove(null),
          });
        }}
      />

      <ImportJurorsDialog
        open={importing}
        onOpenChange={setImporting}
        eventId={eventId}
        categories={categories.data ?? []}
        phases={phases.data ?? []}
        assignments={assignments.data ?? []}
      />

      <NewAccountDialog
        open={creating !== null}
        onOpenChange={(open) => !open && setCreating(null)}
        title="Нов профил за жури"
        description="За член на журито, който още няма профил. Получава роля „Жури“ и може да бъде разпределен веднага."
        initial={accountDraftFrom(creating ?? "")}
        create={async (input) => {
          const credentials = await createJudge.mutateAsync(input);
          setJudge(credentials.subject);
          return credentials;
        }}
        existingAction={(account) =>
          judges.data?.some((j) => j.subject === account.subject)
            ? {
                label: "Избери него",
                run: () => {
                  setJudge(account.subject);
                  setCreating(null);
                },
              }
            : null
        }
      />
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
