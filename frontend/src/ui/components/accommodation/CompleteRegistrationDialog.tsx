import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  useCompleteRegistration,
  useRegistrationCompletion,
} from "@/application/accommodation";
import { useCategories } from "@/application/events";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { RegistrationCompletionFields } from "@/ui/components/accommodation/RegistrationCompletionFields";
import {
  completionDraft,
  completionInput,
  type CompletionDraft,
} from "@/ui/lib/registrationCompletion";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Skeleton } from "@/ui/components/ui/skeleton";

/**
 * „Недовършена регистрация“ (ADR 0011): the rest of a student's
 * registration, from the coach or the Registry. Profile fields are asked
 * only where the profile has none. `onCompleted` runs after saving, e.g. to
 * then mark the arrival.
 */
export function CompleteRegistrationDialog({
  participant,
  eventId,
  onOpenChange,
  onCompleted,
  submitLabel = "Запази",
}: {
  participant: OperationalParticipantDto | null;
  eventId: string;
  onOpenChange: (open: boolean) => void;
  onCompleted?: (participant: OperationalParticipantDto) => void | Promise<void>;
  submitLabel?: string;
}) {
  const registrationId = participant?.registration.id ?? null;
  const view = useRegistrationCompletion(eventId, registrationId);
  const categories = useCategories(eventId);
  const save = useCompleteRegistration(eventId);
  const [draft, setDraft] = useState<CompletionDraft | null>(null);

  useEffect(() => {
    setDraft(
      view.data ? completionDraft(view.data.registration, view.data.profile) : null,
    );
  }, [view.data]);

  const name = participant?.participant?.name ?? participant?.registration.code;
  const organised = view.data?.registration.accommodationType === "organized";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!participant || !view.data || !draft) return;
    const result = completionInput(draft, {
      profile: view.data.profile,
      organised,
      categories: categories.data ?? [],
    });
    if ("error" in result) {
      toast.error(result.error);
      return;
    }
    try {
      await save.mutateAsync({ registrationId: participant.registration.id, input: result.input });
    } catch {
      return; // reported by the mutation
    }
    toast.success(`Регистрацията на ${name} е довършена`);
    await onCompleted?.(participant);
    onOpenChange(false);
  }

  return (
    <Dialog open={participant !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Довършване на регистрацията</DialogTitle>
            <DialogDescription>
              {name} · {participant?.registration.code}
            </DialogDescription>
          </DialogHeader>

          {view.isError ? (
            <p className="text-sm text-destructive" role="alert">
              Данните не могат да се заредят.{" "}
              <button type="button" className="underline" onClick={() => void view.refetch()}>
                Опитай отново
              </button>
            </p>
          ) : !view.data || !draft ? (
            <Skeleton className="h-64 w-full" />
          ) : (
            <RegistrationCompletionFields
              draft={draft}
              onChange={setDraft}
              profile={view.data.profile}
              organised={organised}
              categories={categories.data ?? []}
              disabled={save.isPending}
            />
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={save.isPending}
            >
              Отказ
            </Button>
            <Button type="submit" disabled={save.isPending || !draft}>
              {save.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
