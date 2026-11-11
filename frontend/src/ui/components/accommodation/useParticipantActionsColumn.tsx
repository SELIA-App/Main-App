import type { ColumnDef } from "@tanstack/react-table";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { ActionsCell } from "./ActionsCell";
import { useParticipantSheets } from "./useParticipantSheets";
import type { CallModule } from "./CallStatusField";

/**
 * The ДЕЙСТВИЯ column (Task 19) on the desk row screens (RegistryPage,
 * ParticipantsPage), wired to the shared
 * `useParticipantSheets`. Opt-in (`{ withNote: true }`): the Коментар button +
 * its staff-note dialog, gated on `canWriteStaffNote` independently of the
 * other two buttons. Off by default so the bus screens keep their compact
 * column.
 *
 * Each of the four pages calls this once, appends `column` as its LAST
 * `ColumnDef`, and renders `sheets` once alongside its `<OpsTable>`.
 */
export function useParticipantActionsColumn(
  eventId: string,
  options: {
    withNote?: boolean;
    editFromCard?: boolean;
    additionalCategories?: boolean;
    callModule?: CallModule;
  } = {},
) {
  const {
    withNote = false,
    editFromCard = false,
    additionalCategories = false,
    callModule,
  } = options;
  const { mayManage, mayWriteNote, view, edit, note, sheets } = useParticipantSheets(
    eventId,
    { withNote, editFromCard, additionalCategories, callModule },
  );

  // No `accessorFn`: this is a pure action column with nothing to sort by,
  // and `enableSorting: false` keeps it that way explicitly (TanStack already
  // requires an `accessorFn` to allow sorting, but the flag documents intent
  // rather than relying on that as an implicit side effect).
  const column: ColumnDef<OperationalParticipantDto> = {
    header: "ДЕЙСТВИЯ",
    size: withNote ? 108 : 80,
    enableSorting: false,
    cell: ({ row }) => (
      <ActionsCell
        disabled={!mayManage}
        onView={() => view(row.original)}
        onEdit={() => edit(row.original)}
        note={
          withNote
            ? {
                onOpen: () => note(row.original),
                hasNote: Boolean(row.original.logistics.note),
                disabled: !mayWriteNote,
              }
            : undefined
        }
      />
    ),
  };

  return { column, sheets, openCard: view, openEdit: edit, openNote: note };
}
