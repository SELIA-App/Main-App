import { useMemo, useState } from "react";
import { Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useSubcategories } from "@/application/categories";
import { useCategories } from "@/application/events";
import {
  useAssignJury,
  useCreateJudge,
  useJudges,
  useJuryAssignments,
  usePhases,
  useRemoveJury,
} from "@/application/scoringAdmin";
import type { JuryAssignmentDto } from "@/core/entities";
import { accountDraftFrom } from "@/lib/newAccount";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { NewAccountDialog } from "@/ui/components/NewAccountDialog";
import { Button } from "@/ui/components/ui/button";
import { Combobox } from "@/ui/components/ui/combobox";
import {
  Card,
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
  const phases = usePhases(eventId || undefined);
  const assign = useAssignJury(eventId);
  const remove = useRemoveJury(eventId);

  const [judge, setJudge] = useState("");
  /** The new juror's form, started from what the search was; null when closed. */
  const [creating, setCreating] = useState<string | null>(null);
  const createJudge = useCreateJudge();
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState(ALL);
  const [phaseId, setPhaseId] = useState(ALL);
  const subcategories = useSubcategories(categoryId || undefined);

  const judgeName = useMemo(() => {
    const map = new Map(
      (judges.data ?? []).map((j) => [
        j.subject,
        j.name ?? j.email ?? j.username ?? j.subject,
      ]),
    );
    return (subject: string) => map.get(subject) ?? subject;
  }, [judges.data]);

  const judgeOptions = useMemo(
    () =>
      (judges.data ?? []).map((j) => ({
        value: j.subject,
        label: `${j.name ?? j.username ?? j.subject}${j.email ? ` · ${j.email}` : ""}`,
      })),
    [judges.data],
  );

  const categoryName = useMemo(() => {
    const map = new Map((categories.data ?? []).map((c) => [c.id, c.name]));
    return (id: string) => map.get(id) ?? "—";
  }, [categories.data]);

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
      {
        jurySubject: judge,
        categoryId,
        subcategoryId: subcategoryId === ALL ? null : subcategoryId,
        phaseId: phaseId === ALL ? null : phaseId,
      },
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
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Разпределяне на жури</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <Field label="Член на журито">
            <Combobox
              value={judge}
              onChange={setJudge}
              className="w-56"
              popoverClassName="w-80"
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
              <SelectTrigger className="w-48">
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
              <SelectTrigger className="w-48">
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
              <SelectTrigger className="w-48">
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
        <CardHeader>
          <CardTitle className="text-base">Разпределения</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {assignments.isLoading ? (
            <Skeleton className="m-6 h-24" />
          ) : (assignments.data ?? []).length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-muted-foreground">
              Все още няма разпределено жури.
            </p>
          ) : (
            <ul className="divide-y">
              {assignments.data!.map((a) => (
                <AssignmentRow
                  key={a.id}
                  assignment={a}
                  judgeName={judgeName(a.jurySubject)}
                  categoryName={categoryName(a.categoryId)}
                  phaseName={phaseName(a.phaseId)}
                  removing={remove.isPending}
                  onRemove={() =>
                    remove.mutate(a.id, {
                      onError: (e) => toast.error(errMessage(e)),
                    })
                  }
                />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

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
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function AssignmentRow({
  assignment: a,
  judgeName,
  categoryName,
  phaseName,
  removing,
  onRemove,
}: {
  assignment: JuryAssignmentDto;
  judgeName: string;
  categoryName: string;
  phaseName: string;
  removing: boolean;
  onRemove: () => void;
}) {
  // Resolve the subcategory name lazily (shared cache per category).
  const subcategories = useSubcategories(
    a.subcategoryId ? a.categoryId : undefined,
  );
  const subName = a.subcategoryId
    ? (subcategories.data?.find((s) => s.id === a.subcategoryId)?.name ??
      "възрастова група")
    : "Всички възрастови групи";

  return (
    <li className="flex items-center justify-between gap-4 px-6 py-3">
      <div>
        <div className="font-medium">{judgeName}</div>
        <div className="text-xs text-muted-foreground">
          {categoryName} · {subName} · {phaseName}
        </div>
      </div>
      <Button
        variant="ghost"
        size="icon"
        disabled={removing}
        onClick={onRemove}
        aria-label={
          removing
            ? "Премахване на разпределението"
            : "Премахни разпределението"
        }
      >
        <Trash2 className="h-4 w-4 text-destructive" />
      </Button>
    </li>
  );
}
