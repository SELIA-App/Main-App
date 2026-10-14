import { ArrowRightLeft, Eye, Pencil } from "lucide-react";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";

/**
 * A member chip on the board screens, as legacy's: the name, a red
 * НЯМА ДА ДОЙДЕ tint, and — like legacy's pencil link — buttons that open the
 * shared Детайли / Редактирай sheets (`useParticipantSheets`). The buttons are
 * left out when there's no projection row to open, or `actions` is omitted
 * because the principal lacks `manage:registrations`. `onMove` (gated on
 * `manage:accommodation` by the caller) adds a button to move just this
 * person to another group.
 */
export function ParticipantChip({
  row,
  actions,
  onMove,
}: {
  row: OperationalParticipantDto | undefined;
  actions?: {
    onView: (row: OperationalParticipantDto) => void;
    onEdit: (row: OperationalParticipantDto) => void;
  };
  onMove?: (row: OperationalParticipantDto) => void;
}) {
  // No matching projection row means we simply don't know — default to the
  // non-destructive style rather than implying an absence we haven't confirmed.
  const willAttend = row?.logistics.willAttend ?? true;
  const iconButton =
    "rounded-full p-0.5 opacity-70 hover:bg-background/60 hover:opacity-100";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
        willAttend
          ? "bg-secondary text-secondary-foreground"
          : "bg-destructive/15 text-destructive"
      }`}
      title={willAttend ? undefined : "НЯМА ДА ДОЙДЕ"}
    >
      {row?.participant?.name ?? "—"}
      {willAttend ? "" : " · НЯМА ДА ДОЙДЕ"}
      {row && actions ? (
        <>
          <button
            type="button"
            className={iconButton}
            title="Детайли"
            onClick={() => actions.onView(row)}
          >
            <Eye className="size-3" />
            <span className="sr-only">Детайли</span>
          </button>
          <button
            type="button"
            className={iconButton}
            title="Редактирай"
            onClick={() => actions.onEdit(row)}
          >
            <Pencil className="size-3" />
            <span className="sr-only">Редактирай</span>
          </button>
        </>
      ) : null}
      {row && onMove ? (
        <button
          type="button"
          className={iconButton}
          title="Премести участника"
          onClick={() => onMove(row)}
        >
          <ArrowRightLeft className="size-3" />
          <span className="sr-only">Премести участника</span>
        </button>
      ) : null}
    </span>
  );
}
