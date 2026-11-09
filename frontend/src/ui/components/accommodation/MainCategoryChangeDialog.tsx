import { useEffect, useState } from "react";
import { useSubcategoryNames } from "@/application/events";
import type { MainCategoryChangeIssues } from "@/core/entities";
import {
  canProceed,
  changeDialogRows,
  defaultRemovals,
  removalsToSend,
} from "@/ui/lib/participations";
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

/**
 * Shown when changing the main category touches the person's other
 * participations: lists them all and lets the user choose which affected ones
 * to remove. Confirming hands the chosen ids back for the retried save.
 */
export function MainCategoryChangeDialog({
  issues,
  pending,
  onConfirm,
  onCancel,
}: {
  issues: MainCategoryChangeIssues | null;
  pending: boolean;
  onConfirm: (removeParticipationIds: string[]) => void;
  onCancel: () => void;
}) {
  const rows = issues ? changeDialogRows(issues) : [];
  const [chosen, setChosen] = useState<string[]>([]);
  const subcategories = useSubcategoryNames([
    ...new Set(rows.map((r) => r.categoryId)),
  ]);

  useEffect(() => {
    setChosen(issues ? defaultRemovals(changeDialogRows(issues)) : []);
  }, [issues]);

  const stuck = !canProceed(rows);

  return (
    <Dialog
      open={issues !== null}
      onOpenChange={(open) => {
        if (!open && !pending) onCancel();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Смяна на основната категория</DialogTitle>
          <DialogDescription>
            Промяната засяга други категории на участника. Изберете кои от
            засегнатите да се премахнат; оценките в премахнатите се изтриват.
          </DialogDescription>
        </DialogHeader>

        <ul className="space-y-2">
          {rows.map((r) => {
            const division = r.subcategoryId
              ? subcategories.names.get(r.subcategoryId)
              : null;
            return (
              <li
                key={r.id}
                className="flex items-start gap-3 rounded-md border border-border p-3 text-sm"
              >
                {r.affected && r.removable ? (
                  <Checkbox
                    className="mt-0.5"
                    checked={chosen.includes(r.id)}
                    aria-label={`Премахни ${r.categoryName}`}
                    onCheckedChange={(on) =>
                      setChosen((c) =>
                        on ? [...c, r.id] : c.filter((id) => id !== r.id),
                      )
                    }
                  />
                ) : (
                  <span className="size-4 shrink-0" aria-hidden />
                )}
                <div className="space-y-0.5">
                  <p className="font-medium">
                    {r.categoryName}
                    {division ? ` · ${division}` : ""}
                    {r.isMain ? (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        основна категория
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {r.turnedInAt ? "Предадена" : "Непредадена"}
                    {" · "}
                    {r.affected ? "засегната от промяната" : "не е засегната"}
                  </p>
                  {r.blockedReason && !r.isMain ? (
                    <p className="text-xs text-destructive">
                      Не може да се премахне: {r.blockedReason}.
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>

        {stuck ? (
          <p className="text-sm text-destructive">
            Промяната не може да продължи, докато засегнатите предадени
            категории не бъдат освободени.
          </p>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
            Отказ
          </Button>
          <Button
            type="button"
            disabled={stuck || pending}
            onClick={() => onConfirm(removalsToSend(rows, chosen))}
          >
            {pending ? "Запазване…" : "Потвърди и запази"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
