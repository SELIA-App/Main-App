import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useCompleteParentDetails } from "@/application/accommodation";
import type { GuardianType } from "@/core/entities";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { isAtLeastAge } from "@/lib/datetime";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  normalizeGuardianPhone,
  normalizePhoneNumber,
  validateBulgarianPhone,
  validateParentName,
} from "@/ui/lib/participantValidation";

/**
 * The short parent-details view opened from a row marked "Недовършена
 * регистрация": the parent and the companion, written through
 * `PATCH /registrations/:id` (`events:admin` or a desk). T-shirt, food and the
 * rest stay in `Редактирай`.
 */
export function CompleteParentDetailsDialog({
  open,
  onOpenChange,
  participant,
  eventId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  participant: OperationalParticipantDto | null;
  eventId: string;
}) {
  const save = useCompleteParentDetails(eventId);
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [guardianType, setGuardianType] = useState<GuardianType>("teacher");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");

  useEffect(() => {
    if (!participant || !open) return;
    const r = participant.registration;
    setParentName(r.parentName ?? "");
    setParentPhone(r.parentPhoneNumber ?? "");
    setGuardianType(r.guardianType ?? "teacher");
    setGuardianName(r.guardianName ?? "");
    setGuardianPhone(r.guardianPhoneNumber ?? "");
  }, [participant, open]);

  if (!participant) return null;

  const name = participant.participant?.name ?? participant.registration.code;
  const isAdult = participant.participant?.birthdate
    ? isAtLeastAge(participant.participant.birthdate, 18)
    : participant.registration.guardianType === "standalone";
  const needsCompanion = guardianType === "teacher" || guardianType === "other";
  const pending = save.isPending;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const error =
      validateParentName(parentName) ??
      validateBulgarianPhone(parentPhone) ??
      (needsCompanion ? validateParentName(guardianName) : null) ??
      (needsCompanion ? validateBulgarianPhone(guardianPhone) : null);
    if (error) {
      toast.error(error);
      return;
    }
    try {
      await save.mutateAsync({
        registrationId: participant!.registration.id,
        input: {
          parentName: parentName.trim(),
          parentPhoneNumber: normalizePhoneNumber(parentPhone),
          guardianType,
          guardianName: needsCompanion ? guardianName.trim() : null,
          guardianPhoneNumber: needsCompanion
            ? normalizeGuardianPhone(guardianPhone)
            : null,
        },
      });
    } catch {
      return; // reported by the mutation
    }
    toast.success(`Данните за ${name} са запазени`);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Данни за родител</DialogTitle>
            <DialogDescription>
              {name} · {participant.registration.code}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="parent-name">Родител (имена)</Label>
              <Input
                id="parent-name"
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                disabled={pending}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="parent-phone">Родител (телефон)</Label>
              <Input
                id="parent-phone"
                type="tel"
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value)}
                disabled={pending}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label>Пътува с</Label>
            <Select
              value={guardianType}
              onValueChange={(v) => setGuardianType(v as GuardianType)}
              disabled={pending}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {isAdult || guardianType === "standalone" ? (
                  <SelectItem value="standalone">Сам</SelectItem>
                ) : null}
                <SelectItem value="teacher">Учител</SelectItem>
                <SelectItem value="parent">Родител</SelectItem>
                <SelectItem value="other">Друг придружител</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {needsCompanion ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="guardian-name">Придружител (имена)</Label>
                <Input
                  id="guardian-name"
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  disabled={pending}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="guardian-phone">Придружител (телефон)</Label>
                <Input
                  id="guardian-phone"
                  type="tel"
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                  disabled={pending}
                />
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              Отказ
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Запази
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
