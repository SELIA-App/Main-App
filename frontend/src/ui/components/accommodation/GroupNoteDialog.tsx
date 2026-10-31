import { useState } from "react";
import { useSetTravelGroupNote } from "@/application/accommodation";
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

/** Mirrors the backend's cap on `PATCH …/travel-groups/:id/note`. */
const NOTE_MAX_LENGTH = 2000;

/** The travel group a note is being written for. */
export interface NoteGroup {
  id: string;
  name: string;
  note: string | null;
}

/**
 * The staff-only note on a whole travel group (e.g. "пристигат в 14:00",
 * "ръководителят се обажда при пристигане"), opened from the group's row at
 * the Registry. Like the participant note, saving blank text clears it.
 */
export function GroupNoteDialog({
  eventId,
  group,
  onOpenChange,
}: {
  eventId: string;
  group: NoteGroup | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={group !== null} onOpenChange={onOpenChange}>
      {group ? (
        // Keyed by group so the textarea re-seeds every time it opens.
        <NoteForm
          key={group.id}
          eventId={eventId}
          group={group}
          onDone={() => onOpenChange(false)}
        />
      ) : null}
    </Dialog>
  );
}

function NoteForm({
  eventId,
  group,
  onDone,
}: {
  eventId: string;
  group: NoteGroup;
  onDone: () => void;
}) {
  const setNote = useSetTravelGroupNote(eventId);
  const [text, setText] = useState(group.note ?? "");

  const save = (note: string | null) => {
    setNote.mutate({ travelGroupId: group.id, note }, { onSuccess: onDone });
  };

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>Коментар за групата</DialogTitle>
        <DialogDescription>
          {group.name} · вижда се само от екипа
        </DialogDescription>
      </DialogHeader>
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={NOTE_MAX_LENGTH}
        rows={6}
        placeholder="Напр. пристигат в 14:00"
        disabled={setNote.isPending}
      />
      <p className="text-right text-xs text-muted-foreground">
        {text.length}/{NOTE_MAX_LENGTH}
      </p>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={setNote.isPending || !group.note}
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
