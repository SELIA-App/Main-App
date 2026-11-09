import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeftRight, CheckCircle2, Loader2, Search, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useCategories } from "@/application/events";
import { useFindNewcomer, useSubstituteParticipant } from "@/application/accommodation";
import type {
  OperationalParticipantDto,
  SubstituteParticipantInput,
  SubstitutionLookupDto,
  SubstitutionPlace,
} from "@/core/entities/accommodation";
import { RegistrationCompletionFields } from "@/ui/components/accommodation/RegistrationCompletionFields";
import {
  completionDraft,
  completionInput,
  type CompletionDraft,
} from "@/ui/lib/registrationCompletion";
import { validateSingleCyrillicName } from "@/ui/lib/participantValidation";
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
import { Badge } from "@/ui/components/ui/badge";

interface NewAccount {
  email: string;
  phone: string;
  givenName: string;
  familyName: string;
}

const EMPTY_ACCOUNT: NewAccount = { email: "", phone: "", givenName: "", familyName: "" };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A new account starts from what was searched: an e-mail or a phone. */
function accountFrom(query: string): NewAccount {
  const value = query.trim();
  if (value.includes("@")) return { ...EMPTY_ACCOUNT, email: value };
  if (/^\+?[\d\s\-()]{6,}$/.test(value)) return { ...EMPTY_ACCOUNT, phone: value };
  return EMPTY_ACCOUNT;
}

function namesError(account: Pick<NewAccount, "givenName" | "familyName">): string | null {
  return (
    validateSingleCyrillicName(account.givenName, "Собствено име") ??
    validateSingleCyrillicName(account.familyName, "Фамилия")
  );
}

function newAccountError(account: NewAccount): string | null {
  if (!EMAIL_PATTERN.test(account.email.trim())) return "Въведете валиден имейл";
  if (account.phone.replace(/\D/g, "").length < 6) return "Въведете валиден телефон";
  return namesError(account);
}

const clean = (value: string) => value.trim().replace(/[\s ]+/g, " ");

/**
 * „Замяна на участник на терен“ (ADR 0011). The newcomer is found by one
 * exact e-mail, phone, participant code or Logto ID, or added with an
 * e-mail, a phone and two names. On the coach that is all, and they board;
 * the rest waits for „Недовършена регистрация“. At the Registry the whole
 * registration is taken at once, and they arrive.
 */
export function SubstituteParticipantDialog({
  open,
  onOpenChange,
  participant,
  eventId,
  at,
  initialConfirmBoarded = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  participant: OperationalParticipantDto | null;
  eventId: string;
  at: SubstitutionPlace;
  initialConfirmBoarded?: boolean;
}) {
  const categories = useCategories(eventId);
  const find = useFindNewcomer(eventId);
  const substitute = useSubstituteParticipant(eventId);

  const [confirmBoarded, setConfirmBoarded] = useState(initialConfirmBoarded);
  const [showBoardedConfirmDialog, setShowBoardedConfirmDialog] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<SubstitutionLookupDto | null>(null);
  const [adding, setAdding] = useState(false);
  const [account, setAccount] = useState<NewAccount>(EMPTY_ACCOUNT);
  const [draft, setDraft] = useState<CompletionDraft>(() => completionDraft({}));

  useEffect(() => {
    if (!participant || !open) return;
    const source = participant.registration;
    setConfirmBoarded(initialConfirmBoarded);
    setShowBoardedConfirmDialog(false);
    setQuery("");
    setFound(null);
    setAdding(false);
    setAccount(EMPTY_ACCOUNT);
    // The companion of the absent participant is a suggestion to check.
    setDraft(
      completionDraft({
        guardianType: source.guardianType,
        guardianName: source.guardianName,
        guardianPhoneNumber: source.guardianPhoneNumber,
      }),
    );
  }, [participant, open, initialConfirmBoarded]);

  if (!participant) return null;

  // The three names, not the display name: that may carry the code, shown apart.
  const person = participant.participant;
  const originalName =
    [person?.givenName, person?.middleName, person?.familyName].filter(Boolean).join(" ") ||
    person?.name ||
    participant.registration.code;
  const isStandalone = participant.registration.guardianType === "standalone";
  const organised = participant.registration.accommodationType === "organized";
  const atRegistry = at === "registry";
  const chosen = found?.found && !found.alreadyRegistered ? found : null;
  // A found account without its two names gets them here (ADR 0011).
  const askGiven = Boolean(chosen && !chosen.profile.givenName);
  const askFamily = Boolean(chosen && !chosen.profile.familyName);
  // Someone who has arrived is not absent: the Registry corrects the status first.
  const sourceArrived = participant.logistics.arrivedAt !== null;
  const ready = (Boolean(chosen) || adding) && !sourceArrived;
  const pending = substitute.isPending;
  const newcomerName = chosen
    ? [
        chosen.profile.givenName || clean(account.givenName),
        chosen.profile.familyName || clean(account.familyName),
      ]
        .filter(Boolean)
        .join(" ")
    : `${clean(account.givenName)} ${clean(account.familyName)}`.trim();

  const search = async () => {
    if (!query.trim()) return;
    try {
      const result = await find.mutateAsync(query.trim());
      setFound(result);
      setAdding(false);
      setAccount(EMPTY_ACCOUNT);
      if (result.found) {
        setDraft((prev) => ({
          ...prev,
          tshirtGender: prev.tshirtGender || result.profile.gender || "",
        }));
      }
    } catch {
      // reported by the mutation
    }
  };

  const startAdding = () => {
    setAdding(true);
    setAccount(accountFrom(query));
  };

  /** The request, or the first thing to fix. */
  const request = (): SubstituteParticipantInput | string => {
    let newcomer: SubstituteParticipantInput["newcomer"];
    if (chosen) {
      const names = {
        givenName: chosen.profile.givenName ?? account.givenName,
        familyName: chosen.profile.familyName ?? account.familyName,
      };
      const error = namesError(names);
      if (error) return error;
      newcomer = {
        subject: chosen.subject,
        ...(askGiven ? { givenName: clean(account.givenName) } : {}),
        ...(askFamily ? { familyName: clean(account.familyName) } : {}),
      };
    } else {
      const error = newAccountError(account);
      if (error) return error;
      newcomer = {
        email: account.email.trim().toLowerCase(),
        phone: account.phone.trim(),
        givenName: clean(account.givenName),
        familyName: clean(account.familyName),
      };
    }
    if (!atRegistry) {
      return {
        at,
        expectedBusId: participant.bus?.id ?? null,
        newcomer,
        confirmBoarded: confirmBoarded || undefined,
      };
    }
    const completion = completionInput(draft, {
      profile: chosen?.profile ?? {},
      organised,
      categories: categories.data ?? [],
    });
    if ("error" in completion) return completion.error;
    return {
      at,
      expectedBusId: null,
      newcomer,
      completion: completion.input,
      confirmBoarded: confirmBoarded || undefined,
    };
  };

  const execute = async (overrideConfirmBoarded?: boolean) => {
    const input = request();
    if (typeof input === "string") {
      toast.error(input);
      return;
    }
    if (overrideConfirmBoarded) input.confirmBoarded = true;
    try {
      await substitute.mutateAsync({
        sourceRegistrationId: participant.registration.id,
        input,
      });
      toast.success(`Участникът е заменен с ${newcomerName}`);
      onOpenChange(false);
    } catch (error: unknown) {
      const status = (error as { status?: number } | null)?.status;
      const message = (error as { message?: string } | null)?.message ?? "";
      if (status === 409 && message.includes("качен")) {
        setShowBoardedConfirmDialog(true);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const input = request();
    if (typeof input === "string") {
      toast.error(input);
      return;
    }
    if (participant.logistics.boardedAt !== null && !confirmBoarded) {
      setShowBoardedConfirmDialog(true);
      return;
    }
    await execute();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader className="text-left">
            {/* `pr-6` keeps the title clear of the close button. */}
            <DialogTitle className="flex items-start gap-2 pr-6 leading-snug">
              <ArrowLeftRight className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              Замяна на участник на терен
            </DialogTitle>
            <DialogDescription>
              {atRegistry
                ? "Записвате новия ученик с всички данни. Той се отбелязва като пристигнал."
                : "Записвате новия ученик на мястото на отсъстващия и той се отбелязва като качен. Останалите данни попълвате после от „Недовършена регистрация“."}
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
          <div className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs dark:border-amber-800 dark:bg-amber-950/40">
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

          {sourceArrived ? (
            <div
              className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive"
              role="alert"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <strong>{originalName}</strong> е отбелязан като дошъл на регистратурата
                и не може да бъде заменен. Ако това е грешка, първо сменете статуса му.
              </div>
            </div>
          ) : null}

          {!sourceArrived && (participant.logistics.boardedAt !== null || confirmBoarded) && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:border-amber-800 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <strong>Внимание:</strong> Отсъстващият ученик ({originalName}) вече е
                отбелязан като качен в автобуса. При потвърждение замяната ще го отпише, а новият ще бъде
                отбелязан като {atRegistry ? "пристигнал" : "качен"}.
              </div>
            </div>
          )}

          {/* Step 1: who takes the place */}
          <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                1. Заместник
              </span>
              {chosen ? (
                <Badge variant="success" className="text-xs">
                  <span className="flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Намерен профил
                  </span>
                </Badge>
              ) : adding ? (
                <Badge variant="neutral" className="text-xs">
                  <span className="flex items-center gap-1">
                    <UserPlus className="h-3 w-3" /> Нов профил
                  </span>
                </Badge>
              ) : null}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                aria-label="Търсене на заместника"
                placeholder="Имейл, телефон, код или ID"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setFound(null);
                  setAdding(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void search();
                  }
                }}
                disabled={pending}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => void search()}
                disabled={find.isPending || !query.trim() || pending}
              >
                {find.isPending ? (
                  <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="mr-2 h-3.5 w-3.5" />
                )}
                Търси
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Търси се само по цялата стойност: целия имейл, телефон, 5-цифрения код на
              участника или ID на профила.
            </p>

            {found?.found ? (
              <div className="rounded-md border bg-background p-2.5 text-sm">
                <div className="font-medium">
                  {[found.profile.givenName, found.profile.middleName, found.profile.familyName]
                    .filter(Boolean)
                    .join(" ") || "—"}
                </div>
                <div className="text-xs text-muted-foreground">
                  {[found.profile.email, found.profile.phone].filter(Boolean).join(" · ") || "—"}
                </div>
                {found.alreadyRegistered ? (
                  <p className="mt-1.5 text-xs text-destructive" role="alert">
                    Този човек вече е регистриран за състезанието и не може да замени друг.
                  </p>
                ) : null}
                {askGiven || askFamily ? (
                  <div className="mt-2.5 space-y-2">
                    <p className="text-xs text-muted-foreground">
                      В профила липсват имена. Попълнете ги:
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {(
                        [
                          ["givenName", "Собствено име", askGiven],
                          ["familyName", "Фамилия", askFamily],
                        ] as const
                      ).map(([key, label, ask]) =>
                        ask ? (
                          <div key={key} className="space-y-1">
                            <Label htmlFor={`found-${key}`} className="text-xs">
                              {label} <span className="text-destructive">*</span>
                            </Label>
                            <Input
                              id={`found-${key}`}
                              value={account[key]}
                              onChange={(e) =>
                                setAccount((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                              disabled={pending}
                            />
                          </div>
                        ) : null,
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : found && !adding ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background p-2.5 text-sm">
                <span className="text-muted-foreground">Няма профил с тази стойност.</span>
                <Button type="button" size="sm" onClick={startAdding} disabled={pending}>
                  <UserPlus className="mr-2 h-3.5 w-3.5" /> Добави
                </Button>
              </div>
            ) : null}

            {adding ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(
                  [
                    ["email", "Имейл", "email"],
                    ["phone", "Телефон", "tel"],
                    ["givenName", "Собствено име", "text"],
                    ["familyName", "Фамилия", "text"],
                  ] as const
                ).map(([key, label, type]) => (
                  <div key={key} className="space-y-1">
                    <Label htmlFor={`newcomer-${key}`} className="text-xs">
                      {label} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id={`newcomer-${key}`}
                      type={type}
                      value={account[key]}
                      onChange={(e) => setAccount((prev) => ({ ...prev, [key]: e.target.value }))}
                      disabled={pending}
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {atRegistry && ready ? (
            <div className="space-y-3 rounded-lg border p-3">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                2. Регистрация
              </span>
              <RegistrationCompletionFields
                draft={draft}
                onChange={setDraft}
                profile={chosen?.profile ?? {}}
                organised={organised}
                categories={categories.data ?? []}
                disabled={pending}
              />
            </div>
          ) : null}

          <DialogFooter className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              Отказ
            </Button>
            <Button type="submit" disabled={!ready || pending}>
              {pending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Изпълнение на замяна...
                </>
              ) : (
                "Потвърди замяната"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>

      <AlertDialog open={showBoardedConfirmDialog} onOpenChange={setShowBoardedConfirmDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Отсъстващият ученик вече е отбелязан като качен</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <span>
                Отсъстващият ученик <strong>{originalName}</strong> вече е отбелязан като качен в автобуса.
              </span>
              <span className="block text-xs text-muted-foreground">
                Потвърждавате ли замяната му с <strong>{newcomerName}</strong>? Предишният
                участник ще бъде отписан, а новият ще бъде отбелязан като{" "}
                {atRegistry ? "пристигнал" : "качен"}.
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
                await execute(true);
              }}
              className="bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-600 dark:hover:bg-amber-700"
            >
              Потвърди замяната
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
