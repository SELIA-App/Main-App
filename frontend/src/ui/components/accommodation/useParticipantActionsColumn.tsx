import { useMemo, useState } from "react";
import { useCategories } from "@/application/events";
import { useMe } from "@/application/me";
import { useEventParticipants } from "@/application/registrations";
import type { EventParticipant } from "@/core/entities";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { ActionsCell } from "./ActionsCell";
import type { OpsColumn } from "./OpsTable";
import { ParticipantCardSheet } from "./ParticipantCardSheet";
import { ParticipantEditSheet } from "./ParticipantEditSheet";
import { canManageRegistrations } from "./scopes";

/**
 * Shared wiring for the ДЕЙСТВИЯ column (Task 19) on the four row screens
 * (RegistryPage, ParticipantsPage, BusBoardingPage, InBusPage). Centralizes:
 *
 * - the full registration + Logto-profile fetch (`useEventParticipants` —
 *   the same hook/query key the admin console already uses; no new
 *   gateway), gated on `canManageRegistrations` so a principal without the
 *   scope never fires the request at all;
 * - the registration-id -> `EventParticipant` lookup the card/edit sheets
 *   need, joined against the page's own `OperationalParticipantDto` rows by
 *   registration id (per the task brief — two data sources, one join);
 * - the category-id -> name lookup both sheets need for `КАТЕГОРИЯ`;
 * - the open/close state for both sheets.
 *
 * Each of the four pages calls this once, appends `column` as its LAST
 * `OpsColumn`, and renders `sheets` once alongside its `<OpsTable>`.
 */
export function useParticipantActionsColumn(eventId: string) {
  const me = useMe();
  const mayManage = canManageRegistrations(me.data);
  const participants = useEventParticipants(eventId, mayManage);
  const categories = useCategories(eventId);

  const [viewingRow, setViewingRow] = useState<OperationalParticipantDto | null>(
    null,
  );
  const [editingRow, setEditingRow] = useState<OperationalParticipantDto | null>(
    null,
  );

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

  const column: OpsColumn<OperationalParticipantDto> = {
    header: "ДЕЙСТВИЯ",
    className: "w-20",
    cell: (row) => (
      <ActionsCell
        disabled={!mayManage}
        onView={() => setViewingRow(row)}
        onEdit={() => setEditingRow(row)}
      />
    ),
  };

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
    </>
  );

  return { column, sheets };
}
