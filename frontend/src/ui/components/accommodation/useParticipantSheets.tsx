import { useMemo, useState } from "react";
import { useCategories } from "@/application/events";
import { useMe } from "@/application/me";
import { useEventParticipants } from "@/application/registrations";
import type { EventParticipant } from "@/core/entities";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { ParticipantCardSheet } from "./ParticipantCardSheet";
import { ParticipantEditSheet } from "./ParticipantEditSheet";
import { StaffNoteDialog } from "./StaffNoteDialog";
import { canManageRegistrations, canWriteStaffNote } from "./scopes";

/**
 * The Детайли / Редактирай sheets (and the opt-in Коментар dialog) for any
 * screen that lists `OperationalParticipantDto` rows — the table screens via
 * `useParticipantActionsColumn`, the board screens through their member chips.
 * Centralizes:
 *
 * - the full registration + Logto-profile fetch (`useEventParticipants` —
 *   the same hook/query key the admin console already uses; no new
 *   gateway), gated on `canManageRegistrations` so a principal without the
 *   scope never fires the request at all;
 * - the registration-id -> `EventParticipant` lookup the card/edit sheets
 *   need, joined against the page's own `OperationalParticipantDto` rows by
 *   registration id (two data sources, one join);
 * - the category-id -> name lookup both sheets need for `КАТЕГОРИЯ`;
 * - the open/close state for every sheet.
 *
 * The caller renders `sheets` once and opens them with `view` / `edit` /
 * `note`, honouring `mayManage` / `mayWriteNote` for its own buttons.
 */
export function useParticipantSheets(
  eventId: string,
  options: { withNote?: boolean } = {},
) {
  const { withNote = false } = options;
  const me = useMe();
  const mayManage = canManageRegistrations(me.data);
  const mayWriteNote = canWriteStaffNote(me.data);
  const participants = useEventParticipants(eventId, mayManage);
  const categories = useCategories(eventId);

  const [viewingRow, setViewingRow] = useState<OperationalParticipantDto | null>(
    null,
  );
  const [editingRow, setEditingRow] = useState<OperationalParticipantDto | null>(
    null,
  );
  const [noteRow, setNoteRow] = useState<OperationalParticipantDto | null>(null);

  const fullById = useMemo(() => {
    const map = new Map<string, EventParticipant>();
    for (const p of participants.data ?? []) map.set(p.registration.id, p);
    return map;
  }, [participants.data]);

  const categoryName = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories.data ?? []) map.set(c.id, c.name);
    return (id: string | null) => (id ? map.get(id) ?? "—" : "—");
  }, [categories.data]);

  const sheets = (
    <>
      <ParticipantCardSheet
        row={viewingRow}
        full={viewingRow ? fullById.get(viewingRow.registration.id) : undefined}
        categoryName={categoryName}
        onOpenChange={(open) => {
          if (!open) setViewingRow(null);
        }}
      />
      <ParticipantEditSheet
        eventId={eventId}
        row={editingRow}
        full={editingRow ? fullById.get(editingRow.registration.id) : undefined}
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
