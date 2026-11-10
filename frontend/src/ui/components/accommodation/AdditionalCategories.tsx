import { useState } from "react";
import { Plus, Trash2, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import {
  useAddParticipation,
  useParticipations,
  useRemoveParticipation,
} from "@/application/participations";
import {
  canAddParticipations,
  canManageParticipations,
  useMe,
} from "@/application/me";
import type { AdditionalCategoryRef, ParticipationDto } from "@/core/entities";
import { removalBlockedReason } from "@/ui/lib/participations";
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

/** The read-only list: for those who may not add or remove, and for a card outside editing. */
export function AdditionalCategoriesList({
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
  const add = useAddParticipation(eventId, registrationId);
  const remove = useRemoveParticipation(eventId, registrationId);
  const [toRemove, setToRemove] = useState<ParticipationDto | null>(null);
  const [picked, setPicked] = useState("");

  const additional = (participations.data?.participations ?? []).filter(
    (p) => !p.isMain,
  );
  // Only what the person meets the conditions of; nothing else can be picked.
  const offered = participations.data?.offeredCategories ?? [];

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

      {offered.length > 0 ? (
        <div className="flex items-center gap-2">
          <Select value={picked} onValueChange={setPicked}>
            <SelectTrigger className="w-full" aria-label="Категория за добавяне">
              <SelectValue placeholder="Изберете категория…" />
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
      ) : null}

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

/** Changes picked in an edit form, applied only when the form is saved. */
export interface AdditionalCategoriesDraft {
  /** Category ids to add. */
  add: string[];
  /** Participation ids to remove. */
  remove: string[];
}

/**
 * „Допълнителни категории“ inside an edit form: additions and removals are only
 * picked here (`draft`) and the form applies them with its own „Запази“ — its
 * „Отказ“ drops them. Those who may not add see the read-only list.
 */
export function AdditionalCategoriesEditor({
  eventId,
  registrationId,
  current,
  draft,
  onDraftChange,
  disabled = false,
}: {
  eventId: string;
  registrationId: string;
  current: readonly AdditionalCategoryRef[] | undefined;
  draft: AdditionalCategoriesDraft;
  onDraftChange: (draft: AdditionalCategoriesDraft) => void;
  disabled?: boolean;
}) {
  const me = useMe();
  if (!canAddParticipations(me.data)) {
    return <AdditionalCategoriesList current={current} />;
  }
  return (
    <DraftAdditionalCategories
      eventId={eventId}
      registrationId={registrationId}
      mayRemove={canManageParticipations(me.data)}
      draft={draft}
      onDraftChange={onDraftChange}
      disabled={disabled}
    />
  );
}

function DraftAdditionalCategories({
  eventId,
  registrationId,
  mayRemove,
  draft,
  onDraftChange,
  disabled,
}: {
  eventId: string;
  registrationId: string;
  mayRemove: boolean;
  draft: AdditionalCategoriesDraft;
  onDraftChange: (draft: AdditionalCategoriesDraft) => void;
  disabled: boolean;
}) {
  const participations = useParticipations(eventId, registrationId);
  const [picked, setPicked] = useState("");

  const additional = (participations.data?.participations ?? []).filter(
    (p) => !p.isMain,
  );
  // Only what the person meets the conditions of; nothing else can be picked.
  const offered = participations.data?.offeredCategories ?? [];
  const offeredName = new Map(offered.map((c) => [c.id, c.name]));
  const pickable = offered.filter((c) => !draft.add.includes(c.id));
  const removing = new Set(draft.remove);

  function onAdd() {
    if (!picked) return;
    onDraftChange({ ...draft, add: [...draft.add, picked] });
    setPicked("");
  }
  const toggleRemove = (id: string) =>
    onDraftChange({
      ...draft,
      remove: removing.has(id)
        ? draft.remove.filter((x) => x !== id)
        : [...draft.remove, id],
    });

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
      ) : additional.length === 0 && draft.add.length === 0 ? (
        <p className="text-sm text-muted-foreground">Няма допълнителни категории.</p>
      ) : (
        <ul className="space-y-2">
          {additional.map((p) => {
            const blocked = removalBlockedReason(p);
            const marked = removing.has(p.id);
            return (
              <li key={p.id} className="space-y-0.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className={marked ? "text-muted-foreground line-through" : ""}>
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
                      disabled={disabled || (!marked && blocked !== null)}
                      title={marked ? undefined : (blocked ?? undefined)}
                      aria-label={
                        marked ? `Върни ${label(p)}` : `Премахни ${label(p)}`
                      }
                      onClick={() => toggleRemove(p.id)}
                    >
                      {marked ? <Undo2 /> : <Trash2 />}
                      {marked ? "Върни" : "Премахни"}
                    </Button>
                  ) : null}
                </div>
                {marked ? (
                  <p className="text-xs text-destructive">
                    Ще бъде премахната при запазване, заедно с всички оценки в нея.
                  </p>
                ) : null}
              </li>
            );
          })}
          {draft.add.map((id) => (
            <li key={`add-${id}`} className="flex items-center justify-between gap-2 text-sm">
              <span>
                {offeredName.get(id) ?? "—"}
                <span className="ml-2 text-xs text-muted-foreground">
                  ще бъде добавена при запазване
                </span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                aria-label={`Откажи добавянето на ${offeredName.get(id) ?? "категорията"}`}
                onClick={() =>
                  onDraftChange({ ...draft, add: draft.add.filter((x) => x !== id) })
                }
              >
                <X />
                Откажи
              </Button>
            </li>
          ))}
        </ul>
      )}

      {pickable.length > 0 ? (
        <div className="flex items-center gap-2">
          <Select value={picked} onValueChange={setPicked} disabled={disabled}>
            <SelectTrigger className="w-full" aria-label="Категория за добавяне">
              <SelectValue placeholder="Изберете категория…" />
            </SelectTrigger>
            <SelectContent>
              {pickable.map((c) => (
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
            disabled={disabled || !picked}
            onClick={onAdd}
          >
            <Plus />
            Добави
          </Button>
        </div>
      ) : null}
    </div>
  );
}
