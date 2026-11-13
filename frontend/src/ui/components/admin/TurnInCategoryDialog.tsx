import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { useSubcategories } from "@/application/categories";
import { useParticipantRows } from "@/application/registrations";
import { useTurnInCategory } from "@/application/scoringAdmin";
import type { CategoryDto, ParticipantRowDto } from "@/core/entities";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Label } from "@/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";

export const TURN_IN_CATEGORY_TITLE = "Отбележи категория като предадена";

const ALL = "__all__";

/** What turning in the chosen category or age group would do. */
interface TurnInPlan {
  /** Already turned in there; anything blocks it. */
  alreadyIn: number;
  /** People who would be turned in. */
  people: number;
  /** In a group category, the groups that would be turned in. */
  groups: number;
  notArrived: number;
  notComing: number;
  /** Group category: groups with someone who did not come. */
  groupsMissingSomeone: number;
  /** Group category: people without a group. */
  withoutGroup: number;
}

/**
 * The same rule as the backend's: the active people with a participation in
 * the category (and age group); only those the Registry marked as arrived and
 * not „Няма да дойде“; in a group category whole groups whose members all came.
 */
function planOf(
  rows: ParticipantRowDto[],
  category: CategoryDto,
  subcategoryId: string | null,
): TurnInPlan {
  const plan: TurnInPlan = {
    alreadyIn: 0,
    people: 0,
    groups: 0,
    notArrived: 0,
    notComing: 0,
    groupsMissingSomeone: 0,
    withoutGroup: 0,
  };
  const groups = new Map<string, boolean[]>();
  for (const row of rows) {
    const participation = row.turnIn?.participations.find(
      (part) => part.categoryId === category.id,
    );
    if (!participation) continue;
    if (subcategoryId && participation.subcategoryId !== subcategoryId) continue;
    if (participation.turnedInAt) plan.alreadyIn += 1;
    const notComing = row.turnIn?.willAttend === false;
    const came = Boolean(row.turnIn?.attended) && !notComing;
    if (category.isGroup) {
      const groupId = participation.participantGroup?.id;
      if (!groupId) {
        plan.withoutGroup += 1;
        continue;
      }
      groups.set(groupId, [...(groups.get(groupId) ?? []), came]);
    } else if (came) {
      plan.people += 1;
    } else if (notComing) {
      plan.notComing += 1;
    } else {
      plan.notArrived += 1;
    }
  }
  for (const members of groups.values()) {
    if (members.every(Boolean)) {
      plan.groups += 1;
      plan.people += members.length;
    } else {
      plan.groupsMissingSomeone += 1;
    }
  }
  return plan;
}

const errMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Възникна неочаквана грешка";

/**
 * Turns in, in one step, everyone who came in a category (or one of its age
 * groups) where nothing is turned in yet: pick the category, see how many
 * would be marked and who is left out, then confirm once more.
 */
export function TurnInCategoryDialog({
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
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState(ALL);
  const [confirming, setConfirming] = useState(false);
  const participants = useParticipantRows(eventId || undefined, open);
  const subcategories = useSubcategories(categoryId || undefined);
  const turnIn = useTurnInCategory(eventId);

  const category = categories.find((c) => c.id === categoryId);
  // A group category is turned in whole: its groups may span age groups.
  const ageGroup =
    category && !category.isGroup && subcategoryId !== ALL
      ? (subcategories.data ?? []).find((s) => s.id === subcategoryId)
      : undefined;
  const plan =
    category && participants.data
      ? planOf(participants.data.participants, category, ageGroup?.id ?? null)
      : null;
  const scopeName = category
    ? [category.name, ageGroup?.name].filter(Boolean).join(" · ")
    : "";
  const ready = Boolean(plan && plan.alreadyIn === 0 && plan.people > 0);

  const close = () => {
    onOpenChange(false);
    setCategoryId("");
    setSubcategoryId(ALL);
  };

  const submit = () => {
    if (!category || !plan) return;
    turnIn.mutate(
      {
        categoryId: category.id,
        input: {
          subcategoryId: ageGroup?.id ?? null,
          categoryName: category.name,
          subcategoryName: ageGroup?.name ?? null,
          count: plan.people,
        },
      },
      {
        onSuccess: ({ turnedIn }) => {
          toast.success(`Отбелязани като предадени: ${turnedIn} (${scopeName})`);
          setConfirming(false);
          close();
        },
        onError: (e) => {
          toast.error(errMessage(e));
          setConfirming(false);
        },
      },
    );
  };

  const skipped = plan
    ? category?.isGroup
      ? [
          plan.groupsMissingSomeone > 0 &&
            `${plan.groupsMissingSomeone} ${plan.groupsMissingSomeone === 1 ? "група" : "групи"} с недошъл или с „Няма да дойде“`,
          plan.withoutGroup > 0 && `${plan.withoutGroup} без група`,
        ]
      : [
          plan.notArrived > 0 && `${plan.notArrived} не са дошли`,
          plan.notComing > 0 && `${plan.notComing} с „Няма да дойде“`,
        ]
    : [];
  const skippedText = skipped.filter(Boolean).join(", ");

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{TURN_IN_CATEGORY_TITLE}</DialogTitle>
            <DialogDescription>
              Отбелязва наведнъж работите на всички дошли в категорията или във
              възрастовата група. Може само ако там още няма нито една предадена
              работа. Отбелязаните поотделно се махат от „Предадени работи“.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="turn-in-category">Категория</Label>
              <Select
                value={categoryId}
                onValueChange={(v) => {
                  setCategoryId(v);
                  setSubcategoryId(ALL);
                }}
              >
                <SelectTrigger id="turn-in-category" className="w-full">
                  <SelectValue placeholder="Изберете категория" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="turn-in-subcategory">Възрастова група</Label>
              <Select
                value={category?.isGroup ? ALL : subcategoryId}
                onValueChange={setSubcategoryId}
                disabled={!category || category.isGroup}
              >
                <SelectTrigger id="turn-in-subcategory" className="w-full">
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
            </div>
          </div>
          {category?.isGroup ? (
            <p className="text-xs text-muted-foreground">
              Груповата категория се отбелязва цялата: предава се всяка група, на
              която всички членове са дошли.
            </p>
          ) : null}

          {!category ? null : participants.isLoading || !plan ? (
            <Skeleton className="h-16 w-full" />
          ) : plan.alreadyIn > 0 ? (
            <p
              role="alert"
              className="flex gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
              Вече има предадени работи ({plan.alreadyIn}), затова не може да се
              отбележи наведнъж. Отбележете останалите от „Предадени работи“.
            </p>
          ) : (
            <div className="space-y-1 rounded-md border p-3 text-sm">
              <p>
                Ще бъдат отбелязани:{" "}
                <span className="font-semibold tabular-nums">{plan.people}</span>
                {category.isGroup ? ` (${plan.groups} ${plan.groups === 1 ? "група" : "групи"})` : ""}
              </p>
              {skippedText ? (
                <p className="text-muted-foreground">Пропуснати: {skippedText}.</p>
              ) : null}
              {plan.people === 0 ? (
                <p className="text-muted-foreground">Няма дошли за отбелязване.</p>
              ) : null}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Отказ
            </Button>
            <Button type="button" disabled={!ready} onClick={() => setConfirming(true)}>
              Отбележи{plan && ready ? ` ${plan.people}` : ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirming}
        onOpenChange={(next) => !next && !turnIn.isPending && setConfirming(false)}
        title="Да се отбележат ли като предадени?"
        description={
          plan
            ? `${scopeName}: ${plan.people} ${plan.people === 1 ? "участник" : "участници"} ще бъдат отбелязани като предали работа. Наведнъж това не може да се отмени — само поотделно от „Предадени работи“.`
            : undefined
        }
        confirmLabel="Отбележи"
        loading={turnIn.isPending}
        onConfirm={submit}
      />
    </>
  );
}
