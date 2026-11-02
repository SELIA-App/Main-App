import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeftRight, AlertTriangle, CheckCircle2, Loader2, Search, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useCategories } from "@/application/events";
import {
  useLookupLogtoUser,
  useSubstituteParticipant,
} from "@/application/accommodation";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import {
  validateBirthdateAndAge,
  validateSingleCyrillicName,
} from "@/ui/lib/participantValidation";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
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
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Badge } from "@/ui/components/ui/badge";

export function SubstituteParticipantDialog({
  open,
  onOpenChange,
  participant,
  expectedBusId,
  eventId,
  initialConfirmBoarded = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  participant: OperationalParticipantDto | null;
  expectedBusId: string;
  eventId: string;
  initialConfirmBoarded?: boolean;
}) {
  const categoriesQuery = useCategories(eventId);
  const lookupUser = useLookupLogtoUser(eventId);
  const substitute = useSubstituteParticipant(eventId);

  const [confirmBoarded, setConfirmBoarded] = useState(initialConfirmBoarded);
  const [showBoardedConfirmDialog, setShowBoardedConfirmDialog] = useState(false);

  const [searchEmail, setSearchEmail] = useState("");
  const [searchPhone, setSearchPhone] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [accountFound, setAccountFound] = useState(false);
  const [lastSearchedKey, setLastSearchedKey] = useState<string | null>(null);

  const [givenName, setGivenName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [birthdate, setBirthdate] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "">("");

  const [categoryId, setCategoryId] = useState("");
  const [grade, setGrade] = useState<number | "">("");

  useEffect(() => {
    if (participant && open) {
      setConfirmBoarded(initialConfirmBoarded);
      setShowBoardedConfirmDialog(false);
      setSearchEmail("");
      setSearchPhone("");
      setHasSearched(false);
      setAccountFound(false);
      setLastSearchedKey(null);
      setGivenName("");
      setMiddleName("");
      setFamilyName("");
      setBirthdate("");
      setGender("");
      setCategoryId("");
      setGrade("");
    }
  }, [participant, open, initialConfirmBoarded]);

  if (!participant) return null;

  const originalName =
    participant.participant?.name ?? participant.registration.code;
  const isStandalone = participant.registration.guardianType === "standalone";

  const email = searchEmail.trim();
  const phone = searchPhone.trim();

  const isEmailFormatValid = Boolean(email) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const isPhoneFormatValid = Boolean(phone) && phone.replace(/\D/g, "").length >= 6;

  const isIdentifierValid = isEmailFormatValid && isPhoneFormatValid;

  const isGivenNameValid = validateSingleCyrillicName(givenName, "Име") === null;
  const isMiddleNameValid = validateSingleCyrillicName(middleName, "Презиме") === null;
  const isFamilyNameValid = validateSingleCyrillicName(familyName, "Фамилия") === null;

  const isGenderValid = gender === "male" || gender === "female";

  const isBirthdateValid =
    Boolean(birthdate) &&
    validateBirthdateAndAge(birthdate) === null;

  const isGradeValid = typeof grade === "number" && grade >= 7 && grade <= 12;

  const isCategoryValid = Boolean(categoryId && categoryId.trim());

  const isFormValid =
    isIdentifierValid &&
    isGivenNameValid &&
    isMiddleNameValid &&
    isFamilyNameValid &&
    isGenderValid &&
    isBirthdateValid &&
    isGradeValid &&
    isCategoryValid;

  const handleLookup = async () => {
    const email = searchEmail.trim();
    const phone = searchPhone.trim();

    if (!email && !phone) {
      toast.error("Въведете поне един идентификатор (имейл или телефон)");
      return;
    }

    try {
      const result = await lookupUser.mutateAsync({
        email: email || undefined,
        phone: phone || undefined,
      });

      setHasSearched(true);
      if (result.found) {
        setAccountFound(true);
        if (result.profile) {
          if (result.profile.givenName) setGivenName(result.profile.givenName);
          if (result.profile.middleName) setMiddleName(result.profile.middleName);
          if (result.profile.familyName) setFamilyName(result.profile.familyName);
          if (result.profile.birthdate) setBirthdate(result.profile.birthdate);
          if (result.profile.gender === "male" || result.profile.gender === "female") {
            setGender(result.profile.gender);
          }
          if (result.profile.email) {
            setSearchEmail(result.profile.email);
          }
          if (result.profile.phone) {
            setSearchPhone(result.profile.phone);
          }
        }
        const resolvedEmail = (result.profile?.email || email).trim();
        const resolvedPhone = (result.profile?.phone || phone).trim();
        setLastSearchedKey(`${resolvedEmail.toLowerCase()}|${resolvedPhone.replace(/\s+/g, "")}`);
        toast.info(
          "Намерен е съществуващ профил в Logto. Моля, проверете данните и допълнете липсващите полета.",
        );
      } else {
        setAccountFound(false);
        setLastSearchedKey(`${email.toLowerCase()}|${phone.replace(/\s+/g, "")}`);
        toast.info(
          "Няма намерен профил. Ще бъде създаден нов профил в Logto (имейлът и телефонът са задължителни).",
        );
      }
    } catch {
      // Error handled by reportMutationError
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email) {
      toast.error("Имейлът е задължителен");
      return;
    }
    if (!isEmailFormatValid) {
      toast.error("Моля, въведете валиден имейл адрес");
      return;
    }

    if (!phone) {
      toast.error("Телефонът е задължителен");
      return;
    }
    if (!isPhoneFormatValid) {
      toast.error("Моля, въведете валиден телефонен номер");
      return;
    }

    const givenNameErr = validateSingleCyrillicName(givenName, "Име");
    if (givenNameErr) {
      toast.error(givenNameErr);
      return;
    }
    const middleNameErr = validateSingleCyrillicName(middleName, "Презиме");
    if (middleNameErr) {
      toast.error(middleNameErr);
      return;
    }
    const familyNameErr = validateSingleCyrillicName(familyName, "Фамилия");
    if (familyNameErr) {
      toast.error(familyNameErr);
      return;
    }

    if (!gender) {
      toast.error("Моля, изберете пол за новия участник");
      return;
    }

    const birthdateErr = validateBirthdateAndAge(birthdate);
    if (birthdateErr) {
      toast.error(birthdateErr);
      return;
    }

    if (!grade) {
      toast.error("Моля, изберете клас за новия участник");
      return;
    }

    if (!categoryId) {
      toast.error("Моля, изберете категория за новия участник");
      return;
    }

    const currentKey = `${email.toLowerCase()}|${phone.replace(/\s+/g, "")}`;
    if (lastSearchedKey !== currentKey) {
      try {
        const result = await lookupUser.mutateAsync({
          email: email || undefined,
          phone: phone || undefined,
        });
        setHasSearched(true);
        setLastSearchedKey(currentKey);
        setAccountFound(result.found);
      } catch {
        return;
      }
    }

    if (participant.logistics.boardedAt !== null && !confirmBoarded) {
      setShowBoardedConfirmDialog(true);
      return;
    }

    await executeSubstitution();
  };

  const executeSubstitution = async (overrideConfirmBoarded?: boolean) => {
    const isConfirmed = overrideConfirmBoarded ?? confirmBoarded;
    try {
      await substitute.mutateAsync({
        sourceRegistrationId: participant.registration.id,
        input: {
          expectedBusId,
          identifier: {
            email: email || undefined,
            phone: phone || undefined,
          },
          profile: {
            givenName: givenName.trim().replace(/[\s\u00A0]+/g, " "),
            middleName: middleName.trim().replace(/[\s\u00A0]+/g, " "),
            familyName: familyName.trim().replace(/[\s\u00A0]+/g, " "),
            birthdate,
            gender: gender as "male" | "female",
          },
          categoryId,
          grade: Number(grade),
          confirmBoarded: isConfirmed ? true : undefined,
        },
      });

      toast.success(
        `Участникът е заменен успешно с ${givenName.trim()} ${familyName.trim()}!`,
      );
      onOpenChange(false);
    } catch (error: any) {
      const msg = error?.message || "";
      if (
        msg.includes("качен") ||
        msg.includes("boarded") ||
        error?.status === 409
      ) {
        setShowBoardedConfirmDialog(true);
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader className="text-left">
            {/* `pr-6` keeps the title clear of the close button. */}
            <DialogTitle className="flex items-start gap-2 pr-6 leading-snug">
              <ArrowLeftRight className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              Замяна на участник на терен
            </DialogTitle>
            <DialogDescription>
              Замествате отсъстващ участник на вратата на автобуса.
            </DialogDescription>
            <Link
              to="/guide/$articleSlug"
              params={{ articleSlug: "participant-substitution" }}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-primary underline underline-offset-4"
            >
              Ръководство за замяна (нов раздел)
            </Link>
          </DialogHeader>

          {/* Absent Participant Summary Banner */}
          <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs space-y-1">
            <div className="font-semibold text-amber-900 dark:text-amber-200">
              Отсъстващ ученик:
            </div>
            <div className="grid grid-cols-1 gap-x-2 gap-y-1 text-muted-foreground sm:grid-cols-2">
              <div>
                Име: <strong className="text-foreground">{originalName}</strong>
              </div>
              <div>
                Код: <strong className="text-foreground">{participant.registration.code}</strong>
              </div>
              <div>
                Училище: <span className="text-foreground">{participant.school?.name ?? "—"}</span>
              </div>
              <div>
                Група: <span className="text-foreground">{participant.travelGroup?.name ?? "Индивидуален"}</span>
              </div>
              <div>
                Автобус: <span className="text-foreground">{participant.bus?.name ?? "—"}</span>
              </div>
              <div>
                Пътуване:{" "}
                <Badge variant={isStandalone ? "outline" : "neutral"} className="text-[10px]">
                  {isStandalone ? "Самостоятелно (18+)" : "С придружител"}
                </Badge>
              </div>
            </div>
          </div>

          {/* Boarded warning banner */}
          {(participant.logistics.boardedAt !== null || confirmBoarded) && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-500/10 p-2.5 text-xs flex items-start gap-2 text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
              <div>
                <strong>Внимание:</strong> Този участник вече е отбелязан като качен в автобуса. При потвърждение замяната ще го отпише и ще отбележи новия участник като качен.
              </div>
            </div>
          )}

          {/* Step 1: Account Lookup */}
          <div className="space-y-3 rounded-lg border p-3 bg-muted/20">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                1. Идентификация на заместника в Logto
              </span>
              {hasSearched && (
                <Badge variant={accountFound ? "success" : "neutral"} className="text-xs">
                  {accountFound ? (
                    <span className="flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" /> Намерен профил
                    </span>
                  ) : (
                    <span className="flex items-center gap-1">
                      <UserPlus className="h-3 w-3" /> Нов профил
                    </span>
                  )}
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label htmlFor="search-email" className="text-xs">
                  Имейл <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="search-email"
                  type="email"
                  placeholder="ivan@example.com"
                  value={searchEmail}
                  onChange={(e) => {
                    setSearchEmail(e.target.value);
                    if (accountFound) setAccountFound(false);
                  }}
                  disabled={substitute.isPending}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="search-phone" className="text-xs">
                  Телефон <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="search-phone"
                  type="tel"
                  placeholder="0888123456"
                  value={searchPhone}
                  onChange={(e) => {
                    setSearchPhone(e.target.value);
                    if (accountFound) setAccountFound(false);
                  }}
                  disabled={substitute.isPending}
                />
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleLookup}
              disabled={lookupUser.isPending || (!searchEmail.trim() && !searchPhone.trim())}
              className="w-full sm:w-auto"
            >
              {lookupUser.isPending ? (
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="mr-2 h-3.5 w-3.5" />
              )}
              Провери за профил
            </Button>
          </div>

          {/* Step 2: Three Cyrillic Names, Birthdate and Gender */}
          <div className="space-y-3 rounded-lg border p-3">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              2. Данни за заместника (Кирилица)
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <Label htmlFor="rep-givenName" className="text-xs">
                  Име <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="rep-givenName"
                  placeholder="Иван"
                  value={givenName}
                  onChange={(e) => setGivenName(e.target.value)}
                  required
                  disabled={substitute.isPending}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rep-middleName" className="text-xs">
                  Презиме <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="rep-middleName"
                  placeholder="Иванов"
                  value={middleName}
                  onChange={(e) => setMiddleName(e.target.value)}
                  required
                  disabled={substitute.isPending}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rep-familyName" className="text-xs">
                  Фамилия <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="rep-familyName"
                  placeholder="Петров"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  required
                  disabled={substitute.isPending}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label htmlFor="rep-birthdate" className="text-xs">
                  Рождена дата <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="rep-birthdate"
                  type="date"
                  value={birthdate}
                  onChange={(e) => setBirthdate(e.target.value)}
                  required
                  disabled={substitute.isPending}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rep-gender" className="text-xs">
                  Пол <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={gender}
                  onValueChange={(val) => setGender(val as "male" | "female")}
                  disabled={substitute.isPending}
                >
                  <SelectTrigger id="rep-gender" className="w-full">
                    <SelectValue placeholder="Изберете пол" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value="male">Мъж</SelectItem>
                    <SelectItem value="female">Жена</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Step 3: Grade and Category */}
          <div className="space-y-3 rounded-lg border p-3">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              3. Клас и Категория на заместника
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label htmlFor="rep-grade" className="text-xs">
                  Клас (7-12) <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={grade ? String(grade) : ""}
                  onValueChange={(v) => setGrade(Number(v))}
                  disabled={substitute.isPending}
                >
                  <SelectTrigger id="rep-grade" className="w-full">
                    <SelectValue placeholder="Изберете клас" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {[7, 8, 9, 10, 11, 12].map((g) => (
                      <SelectItem key={g} value={String(g)}>
                        {g} клас
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="rep-category" className="text-xs">
                  Категория <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={categoryId}
                  onValueChange={setCategoryId}
                  disabled={substitute.isPending || categoriesQuery.isLoading}
                >
                  <SelectTrigger id="rep-category" className="w-full">
                    <SelectValue placeholder="Изберете категория" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {(categoriesQuery.data ?? []).map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              * Данните за родител се попълват на по-късен етап (по време на пътя).
            </p>
          </div>

          <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={substitute.isPending}
            >
              Отказ
            </Button>
            <Button
              type="submit"
              disabled={!isFormValid || substitute.isPending || lookupUser.isPending}
            >
              {substitute.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Изпълнение на замяна...
                </>
              ) : lookupUser.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Проверка на профил...
                </>
              ) : (
                "Потвърди замяната"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>

      <AlertDialog
        open={showBoardedConfirmDialog}
        onOpenChange={setShowBoardedConfirmDialog}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Участникът вече е отбелязан като качен</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <span>
                Участникът <strong>{originalName}</strong> вече е отбелязан като качен в автобуса.
              </span>
              <span className="block text-muted-foreground text-xs">
                Потвърждавате ли замяната му с <strong>{givenName.trim()} {familyName.trim()}</strong>?
                Предишният участник ще бъде отписан, а новият ще бъде маркиран като качен.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowBoardedConfirmDialog(false)}>
              Отказ
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                setShowBoardedConfirmDialog(false);
                setConfirmBoarded(true);
                await executeSubstitution(true);
              }}
              className="bg-amber-600 hover:bg-amber-700 text-white dark:bg-amber-600 dark:hover:bg-amber-700"
            >
              Потвърди замяната
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
