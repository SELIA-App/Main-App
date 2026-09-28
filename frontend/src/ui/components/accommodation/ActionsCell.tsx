import { Eye, MessageSquare, Pencil } from "lucide-react";
import { Button } from "@/ui/components/ui/button";

/**
 * The ДЕЙСТВИЯ cell (Task 19). Legacy has four icon buttons per row —
 * purple speech bubble (Коментар), blue eye (Детайли), orange pencil
 * (Редактирай), red trash (Изтрий). Детайли and Редактирай always render;
 * Коментар (the staff-only note, `PATCH …/note`) renders only where the
 * calling page opts in via `note`, with legacy's green dot when a note
 * exists. There is no DELETE endpoint, and this project's rule is that an
 * affordance which cannot work must not appear — not even disabled — so
 * Изтрий never renders.
 */
export function ActionsCell({
  onView,
  onEdit,
  disabled,
  note,
}: {
  onView: () => void;
  onEdit: () => void;
  /** Renders Детайли/Редактирай disabled (not hidden) when the principal lacks
   * `manage:registrations` — see `canManageRegistrations` in scopes.ts. */
  disabled?: boolean;
  /** Opt-in Коментар button. `disabled` here is its own scope gate
   * (`canWriteStaffNote`), independent of the other two buttons'. */
  note?: { onOpen: () => void; hasNote: boolean; disabled?: boolean };
}) {
  return (
    <div className="flex items-center gap-1">
      {note ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title={note.hasNote ? "Бележка (има)" : "Бележка"}
          disabled={note.disabled}
          onClick={note.onOpen}
          className="relative"
        >
          <MessageSquare className="size-3.5" />
          {note.hasNote ? (
            <span
              aria-hidden
              className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-success"
            />
          ) : null}
          <span className="sr-only">
            {note.hasNote ? "Бележка (има)" : "Бележка"}
          </span>
        </Button>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        title="Детайли"
        disabled={disabled}
        onClick={onView}
      >
        <Eye className="size-3.5" />
        <span className="sr-only">Детайли</span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        title="Редактирай"
        disabled={disabled}
        onClick={onEdit}
      >
        <Pencil className="size-3.5" />
        <span className="sr-only">Редактирай</span>
      </Button>
    </div>
  );
}
