import { useEffect, useState } from "react";
import type { EventDto } from "@/core/entities";
import type { DeleteEventInput } from "@/core/ports";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";

type Step = "warning" | "confirmation" | "final";

/**
 * Multi-step destructive-action confirmation. The backend independently
 * validates the submitted name and reason; these checks prevent a live UI
 * button before the final confirmation can be reached.
 */
export function DeleteEventDialog({
  event,
  open,
  onOpenChange,
  loading = false,
  onConfirm,
}: {
  event: EventDto | null | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading?: boolean;
  onConfirm: (input: DeleteEventInput) => void;
}) {
  const [step, setStep] = useState<Step>("warning");
  const [confirmationName, setConfirmationName] = useState("");
  const [deletionReason, setDeletionReason] = useState("");

  useEffect(() => {
    if (!open) {
      setStep("warning");
      setConfirmationName("");
      setDeletionReason("");
    }
  }, [open, event?.id]);

  if (!event) return null;

  const reasonLength = deletionReason.trim().length;
  const nameMatches = confirmationName === event.name;
  const reasonIsValid = reasonLength >= 10 && reasonLength <= 500;
  const detailsValid = nameMatches && reasonIsValid;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        {step === "warning" ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Изтриване на „{event.name}“?</AlertDialogTitle>
              <AlertDialogDescription>
                Състезанието ще бъде окончателно изтрито. Ако в него вече има
                регистрирани участници, изтриването ще бъде блокирано.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={loading}>Отказ</AlertDialogCancel>
              <Button onClick={() => setStep("confirmation")}>Продължи</Button>
            </AlertDialogFooter>
          </>
        ) : null}

        {step === "confirmation" ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Потвърдете изтриването</AlertDialogTitle>
              <AlertDialogDescription>
                Въведете точното име на състезанието и посочете причината за
                изтриването.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="delete-event-name">
                  Въведете „{event.name}“, за да продължите
                </Label>
                <Input
                  id="delete-event-name"
                  value={confirmationName}
                  onChange={(e) => setConfirmationName(e.target.value)}
                  autoComplete="off"
                  aria-invalid={confirmationName.length > 0 && !nameMatches}
                  aria-describedby="delete-event-name-message"
                />
                <p
                  id="delete-event-name-message"
                  className={
                    confirmationName.length > 0 && !nameMatches
                      ? "text-xs text-destructive"
                      : "text-xs text-muted-foreground"
                  }
                >
                  {confirmationName.length > 0 && !nameMatches
                    ? "Името трябва да съвпада точно, включително интервалите и главните/малките букви."
                    : "Името трябва да съвпада точно."}
                </p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="delete-event-reason">
                  Причина за изтриване
                </Label>
                <Textarea
                  id="delete-event-reason"
                  value={deletionReason}
                  onChange={(e) => setDeletionReason(e.target.value)}
                  placeholder="Обяснете защо състезанието трябва да бъде окончателно изтрито."
                  maxLength={500}
                  aria-invalid={deletionReason.length > 0 && !reasonIsValid}
                  aria-describedby="delete-event-reason-message"
                />
                <p
                  id="delete-event-reason-message"
                  className={
                    deletionReason.length > 0 && !reasonIsValid
                      ? "text-xs text-destructive"
                      : "text-xs text-muted-foreground"
                  }
                >
                  {deletionReason.length > 0 && !reasonIsValid
                    ? `Въведете поне 10 символа (${reasonLength}/10).`
                    : `${reasonLength}/500 символа. Изискват се поне 10.`}
                </p>
              </div>
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>Отказ</AlertDialogCancel>
              <Button variant="outline" onClick={() => setStep("warning")}>
                Назад
              </Button>
              <Button disabled={!detailsValid} onClick={() => setStep("final")}>
                Продължи
              </Button>
            </AlertDialogFooter>
          </>
        ) : null}

        {step === "final" ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Последно потвърждение</AlertDialogTitle>
              <AlertDialogDescription>
                На път сте окончателно да изтриете „{event.name}“.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
              <p className="font-medium">Причина за изтриване</p>
              <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                {deletionReason.trim()}
              </p>
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={loading}>Отказ</AlertDialogCancel>
              <Button
                variant="outline"
                disabled={loading}
                onClick={() => setStep("confirmation")}
              >
                Назад
              </Button>
              <Button
                variant="destructive"
                disabled={loading}
                onClick={() =>
                  onConfirm({
                    confirmationName,
                    deletionReason: deletionReason.trim(),
                  })
                }
              >
                {loading ? "Изтриване…" : "Изтрий състезанието"}
              </Button>
            </AlertDialogFooter>
          </>
        ) : null}
      </AlertDialogContent>
    </AlertDialog>
  );
}
