import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  useAddParticipation,
  useParticipations,
  useRemoveParticipation,
} from "@/application/participations";
import { useCategories } from "@/application/events";
import {
  canAddParticipations,
  canManageParticipations,
  useMe,
} from "@/application/me";
import type { AdditionalCategoryRef, ParticipationDto } from "@/core/entities";
import { categoriesToAdd, removalBlockedReason } from "@/ui/lib/participations";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/ui/components/ui/alert-dialog";
import { Button } from "@/ui/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";

const errMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Неуспешна промяна";

const label = (p: ParticipationDto) =>
  p.subcategoryName
    ? `${p.categoryName ?? "—"} · ${p.subcategoryName}`
    : (p.categoryName ?? "—");

/**
 * „Допълнителни категории“ in every participant panel: the categories a person
 * takes part in besides the main one. Everyone who can open the panel reads
 * them (`current`, from the participant list the panel was opened from); those
 * who may add read the fuller list with divisions and turn-ins, and those who
 * may manage participations can also remove.
 */
export function AdditionalCategories({
  eventId,
  registrationId,
  current,
}: {
  eventId: string;
  registrationId: string;
  current: readonly AdditionalCategoryRef[] | undefined;
}) {
  const me = useMe();
  if (!canAddParticipations(me.data)) {
    return <AdditionalCategoriesList current={current} />;
  }
  return (
    <ManageAdditionalCategories
      eventId={eventId}
      registrationId={registrationId}
      mayRemove={canManageParticipations(me.data)}
    />
  );
}

/** The read-only list, for those who may not add or remove. */
function AdditionalCategoriesList({
  current,
}: {
  current: readonly AdditionalCategoryRef[] | undefined;
}) {
  return (
    <div className="space-y-3 border-t border-border pt-4">
      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Допълнителни категории
      </h3>
      {!current || current.length === 0 ? (
        <p className="text-sm text-muted-foreground">Няма допълнителни категории.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {current.map((c) => (
            <li key={c.id}>{c.name}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ManageAdditionalCategories({
  eventId,
  registrationId,
  mayRemove,
}: {
  eventId: string;
  registrationId: string;
  mayRemove: boolean;
}) {
  const participations = useParticipations(eventId, registrationId);
  const categories = useCategories(eventId);
  const add = useAddParticipation(eventId, registrationId);
  const remove = useRemoveParticipation(eventId, registrationId);
  const [toRemove, setToRemove] = useState<ParticipationDto | null>(null);
  const [picked, setPicked] = useState("");

  const all = participations.data ?? [];
  const additional = all.filter((p) => !p.isMain);
  const offered = categoriesToAdd(categories.data ?? [], all);

  function onAdd() {
    if (!picked) return;
    add.mutate(picked, {
      onSuccess: () => {
        setPicked("");
        toast.success("Категорията е добавена");
      },
      onError: (e) => toast.error(errMessage(e)),
    });
  }

  function onConfirmRemove() {
    const target = toRemove;
    if (!target) return;
    remove.mutate(target.id, {
      onSuccess: () => toast.success("Категорията е премахната"),
      onError: (e) => toast.error(errMessage(e)),
      onSettled: () => setToRemove(null),
    });
  }

  return (
    <div className="space-y-3 border-t border-border pt-4">
      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Допълнителни категории
      </h3>

      {participations.isLoading ? (
        <p className="text-sm text-muted-foreground">Зареждане…</p>
      ) : participations.isError ? (
        <p className="text-sm text-destructive">
          Допълнителните категории не можаха да се заредят.
        </p>
      ) : additional.length === 0 ? (
        <p className="text-sm text-muted-foreground">Няма допълнителни категории.</p>
      ) : (
        <ul className="space-y-2">
          {additional.map((p) => {
            const blocked = removalBlockedReason(p);
            return (
              <li
                key={p.id}
                className="flex items-center justify-between gap-2 text-sm"
              >
                <span>
                  {label(p)}
                  {p.turnedInAt ? (
                    <span className="ml-2 text-xs text-muted-foreground">
                      предадена
                    </span>
                  ) : null}
                </span>
                {mayRemove ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={blocked !== null || remove.isPending}
                    title={blocked ?? undefined}
                    aria-label={`Премахни ${label(p)}`}
                    onClick={() => setToRemove(p)}
                  >
                    <Trash2 />
                    Премахни
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex items-center gap-2">
        <Select value={picked} onValueChange={setPicked}>
          <SelectTrigger className="w-full" aria-label="Категория за добавяне">
            <SelectValue
              placeholder={
                offered.length === 0 ? "Няма други категории" : "Изберете категория…"
              }
            />
          </SelectTrigger>
          <SelectContent>
            {offered.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!picked || add.isPending}
          onClick={onAdd}
        >
          <Plus />
          {add.isPending ? "Добавяне…" : "Добави"}
        </Button>
      </div>

      <AlertDialog
        open={toRemove !== null}
        onOpenChange={(open) => {
          if (!open) setToRemove(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Премахване на категория</AlertDialogTitle>
            <AlertDialogDescription>
              {toRemove
                ? `Участието в „${label(toRemove)}“ се премахва. Всички оценки в тази категория се изтриват.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отказ</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                onConfirmRemove();
              }}
              disabled={remove.isPending}
            >
              {remove.isPending ? "Премахване…" : "Премахни"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
