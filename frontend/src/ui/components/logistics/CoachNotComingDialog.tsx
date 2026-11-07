import type { OperationalParticipantDto } from "@/core/entities/accommodation";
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

/** What the escort is about to do with „Няма да дойде“. */
export type CoachNotComingIntent = "mark" | "undo";

/**
 * „Няма да дойде“ on the coach. `mark` confirms the mark; `undo` asks whether
 * the passenger is coming after all and offers to mark them aboard at once
 * (the main action) or only to clear the mark, e.g. a mistake made while
 * phoning the evening before.
 */
export function CoachNotComingDialog({
  participant,
  intent,
  onCancel,
  onMark,
  onUndo,
}: {
  participant: OperationalParticipantDto | null;
  intent: CoachNotComingIntent;
  onCancel: () => void;
  onMark: () => void;
  onUndo: (board: boolean) => void;
}) {
  const name = participant
    ? participant.participant?.name || participant.registration.code
    : "";

  return (
    <AlertDialog
      open={participant !== null}
      onOpenChange={(isOpen) => !isOpen && onCancel()}
    >
      <AlertDialogContent>
        {intent === "mark" ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Няма да дойде?</AlertDialogTitle>
              <AlertDialogDescription>
                Участникът <strong>{name}</strong> ще бъде отбелязан „Няма да дойде“ навсякъде:
                в автобуса, в настаняването и в регистратурата. Обаждането се
                отбелязва като проведено. Докато отбелязването стои, за участника
                в автобуса може да се направи само замяна.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={onCancel}>Отказ</AlertDialogCancel>
              <AlertDialogAction onClick={onMark}>Няма да дойде</AlertDialogAction>
            </AlertDialogFooter>
          </>
        ) : (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Ще дойде ли все пак?</AlertDialogTitle>
              <AlertDialogDescription>
                Участникът <strong>{name}</strong> е отбелязан „Няма да дойде“. Ако
                се е качил, отбележете го като качен. Ако отбелязването е грешка,
                само го махнете.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={onCancel}>Отказ</AlertDialogCancel>
              <Button type="button" variant="outline" onClick={() => onUndo(false)}>
                Само махни „Няма да дойде“
              </Button>
              <AlertDialogAction onClick={() => onUndo(true)}>Качи</AlertDialogAction>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
