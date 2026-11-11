import { useMemo, useState } from "react";
import { useCategories } from "@/application/events";
import { useMe } from "@/application/me";
import type { EventParticipant } from "@/core/entities";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { ParticipantCardSheet } from "./ParticipantCardSheet";
import { ParticipantEditSheet } from "./ParticipantEditSheet";
import type { CallModule } from "./CallStatusField";
import { StaffNoteDialog } from "./StaffNoteDialog";
import {
  canEditRegistrations,
  canReadAccommodationFields,
  canWriteCallStatus,
  canWriteLogisticsCallStatus,
  canWriteStaffNote,
} from "./scopes";

/**
 * The Детайли / Редактирай sheets (and the opt-in Коментар dialog) for any
 * screen that lists `OperationalParticipantDto` rows — the table screens via
 * `useParticipantActionsColumn`, the board screens through their member chips.
 * Centralizes:
 *
 * - the `EventParticipant` the card/edit sheets need, taken from the row
 *   itself: the one participant list already carries the registration and
 *   profile fields the caller's permissions unlock, so no second fetch;
 * - the category-id -> name lookup both sheets need for `КАТЕГОРИЯ`;
 * - the open/close state for every sheet.
 *
 * The caller renders `sheets` once and opens them with `view` / `edit` /
 * `note`, honouring `mayManage` / `mayWriteNote` for its own buttons. With
 * `editFromCard` the card itself offers „Редактирай“ (to those who may edit),
 * so the screen needs only one Детайли button.
 */
export function useParticipantSheets(
  eventId: string,
  options: {
    withNote?: boolean;
    editFromCard?: boolean;
    /**
     * Show „Допълнителни категории“ in the card and the edit sheet. Off by
     * default: only the Registry turns them on, not the participant list,
     * rooms, hotels or coach screens.
     */
    additionalCategories?: boolean;
    /**
     * Whose call the edit sheet changes: the desks' („Обаждане (настаняване)“,
     * the default on the accommodation screens) or Logistics' own (the
     * logistics screens). The other one is shown read-only.
     */
    callModule?: CallModule;
  } = {},
) {
  const {
    withNote = false,
    editFromCard = false,
    additionalCategories = false,
    callModule = "accommodation",
  } = options;
  const me = useMe();
  const mayManage = canEditRegistrations(me.data);
  const mayWriteNote = canWriteStaffNote(me.data);
  const categories = useCategories(eventId);

  const [viewingRow, setViewingRow] = useState<OperationalParticipantDto | null>(
    null,
  );
  const [editingRow, setEditingRow] = useState<OperationalParticipantDto | null>(
    null,
  );
  const [noteRow, setNoteRow] = useState<OperationalParticipantDto | null>(null);

  const fullOf = (
    row: OperationalParticipantDto | null,
  ): EventParticipant | undefined =>
    row
      ? {
          registration: row.registration,
          participant: row.participant,
          cancellationActor: null,
        }
      : undefined;

  const categoryName = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories.data ?? []) map.set(c.id, c.name);
    return (id: string | null) => (id ? map.get(id) ?? "—" : "—");
  }, [categories.data]);

  const sheets = (
    <>
      <ParticipantCardSheet
        row={viewingRow}
        full={fullOf(viewingRow)}
        categoryName={categoryName}
        showAccommodationCall={canReadAccommodationFields(me.data)}
        callModule={callModule}
        showAdditionalCategories={additionalCategories}
        onOpenChange={(open) => {
          if (!open) setViewingRow(null);
        }}
        onEdit={
          editFromCard && mayManage
            ? () => {
                setEditingRow(viewingRow);
                setViewingRow(null);
              }
            : undefined
        }
      />
      <ParticipantEditSheet
        eventId={eventId}
        row={editingRow}
        full={fullOf(editingRow)}
        callModule={callModule}
        showAccommodationCall={canReadAccommodationFields(me.data)}
        mayWriteCall={
          callModule === "logistics"
            ? canWriteLogisticsCallStatus(me.data)
            : canWriteCallStatus(me.data)
        }
        showAdditionalCategories={additionalCategories}
        onOpenChange={(open) => {
          if (!open) setEditingRow(null);
        }}
      />
      {withNote ? (
        <StaffNoteDialog
          eventId={eventId}
          row={noteRow}
          onOpenChange={(open) => {
            if (!open) setNoteRow(null);
          }}
        />
      ) : null}
    </>
  );

  return {
    mayManage,
    mayWriteNote,
    view: setViewingRow,
    edit: setEditingRow,
    note: setNoteRow,
    sheets,
  };
}
