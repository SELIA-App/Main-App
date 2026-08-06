import { Eye, Pencil } from "lucide-react";
import { Button } from "@/ui/components/ui/button";

/**
 * The ДЕЙСТВИЯ cell (Task 19). Legacy has four icon buttons per row —
 * purple speech bubble (Коментар), blue eye (Детайли), orange pencil
 * (Редактирай), red trash (Изтрий). Only Детайли and Редактирай are
 * buildable: there is no notes field anywhere in this API for a comment
 * affordance, and no DELETE endpoint for a delete one. This project's rule
 * is that an affordance which cannot work must not appear — not even
 * disabled — so only these two render, never four.
 */
export function ActionsCell({
  onView,
  onEdit,
  disabled,
}: {
  onView: () => void;
  onEdit: () => void;
  /** Renders both buttons disabled (not hidden) when the principal lacks
   * `manage:registrations` — see `canManageRegistrations` in scopes.ts. */
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center gap-1">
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
