import { useState } from "react";
import { useSetStaffNote } from "@/application/accommodation";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Textarea } from "@/ui/components/ui/textarea";

/** Mirrors the backend's cap on `PATCH …/note`. */
const NOTE_MAX_LENGTH = 2000;

/**
 * Legacy's Коментар modal — the staff-only note on a participant (e.g.
 * rooming requests like "настанени заедно"). Opened from the ДЕЙСТВИЯ
 * column; never shown to the participant themselves.
 *
 * Saving blank text clears the note (the server treats blank as `null`);
 * Изчисти sends `null` explicitly.
 */
export function StaffNoteDialog({
  eventId,
  row,
  onOpenChange,
}: {
  eventId: string;
  row: OperationalParticipantDto | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={row !== null} onOpenChange={onOpenChange}>
      {row ? (
        // Keyed by participant so the textarea re-seeds from the row's note
        // every time the dialog opens on a (possibly different) participant.
        <NoteForm
          key={row.registration.id}
          eventId={eventId}
          row={row}
          onDone={() => onOpenChange(false)}
        />
      ) : null}
    </Dialog>
  );
}

function NoteForm({
  eventId,
  row,
  onDone,
}: {
  eventId: string;
  row: OperationalParticipantDto;
  onDone: () => void;
}) {
  const setNote = useSetStaffNote(eventId);
  const [text, setText] = useState(row.logistics.note ?? "");

  const save = (note: string | null) => {
    setNote.mutate(
      { registrationId: row.registration.id, note },
      { onSuccess: onDone },
    );
  };

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>Бележка</DialogTitle>
        <DialogDescription>
          {row.participant?.name ?? row.registration.code} · вижда се
          само от екипа
        </DialogDescription>
      </DialogHeader>
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={NOTE_MAX_LENGTH}
        rows={6}
        placeholder="Напр. настанени заедно с…"
        disabled={setNote.isPending}
      />
      <p className="text-right text-xs text-muted-foreground">
        {text.length}/{NOTE_MAX_LENGTH}
      </p>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={setNote.isPending || !row.logistics.note}
          onClick={() => save(null)}
        >
          Изчисти
        </Button>
        <Button
          type="button"
          disabled={setNote.isPending}
          onClick={() => save(text.trim() === "" ? null : text)}
        >
          Запази
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
