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
import type { OperationalParticipantDto } from "@/core/entities/accommodation";

export function ConfirmBoardedSubstituteDialog({
  participant,
  open,
  onConfirm,
  onCancel,
}: {
  participant: OperationalParticipantDto | null;
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!participant) return null;

  const name =
    participant.participant?.name ||
    [participant.participant?.givenName, participant.participant?.familyName]
      .filter(Boolean)
      .join(" ") ||
    participant.registration.code;

  return (
    <AlertDialog open={open} onOpenChange={(isOpen) => !isOpen && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Участникът вече е отбелязан като качен</AlertDialogTitle>
          <AlertDialogDescription className="space-y-2">
            <span>
              Участникът <strong>{name}</strong> (код{" "}
              <strong>{participant.registration.code}</strong>) вече е отбелязан като
              качен в автобуса.
            </span>
            <span className="block text-muted-foreground text-xs">
              Сигурни ли сте, че искате да го замените? При потвърждение ще попълните
              данните за новия участник, а старият ще бъде отписан и качването ще се
              прехвърли на новия участник.
            </span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>Отказ</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="bg-amber-600 hover:bg-amber-700 text-white dark:bg-amber-600 dark:hover:bg-amber-700"
          >
            Продължи със замяната
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
