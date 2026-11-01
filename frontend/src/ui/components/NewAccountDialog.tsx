import { useEffect, useState } from "react";
import { Copy, KeyRound } from "lucide-react";
import { toast } from "sonner";
import type {
  ExistingAccount,
  NewAccountInput,
  SignInCredentials,
} from "@/core/entities";
import { ApiError } from "@/infrastructure/http/apiClient";
import { credentialsText, displayPhone } from "@/lib/newAccount";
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

const EMPTY: NewAccountInput = { givenName: "", familyName: "", email: "", phone: "" };

const FIELDS: { key: keyof NewAccountInput; label: string; type: string; autoComplete: string }[] = [
  { key: "givenName", label: "Собствено име", type: "text", autoComplete: "off" },
  { key: "familyName", label: "Фамилия", type: "text", autoComplete: "off" },
  { key: "email", label: "Имейл", type: "email", autoComplete: "off" },
  { key: "phone", label: "Телефон", type: "tel", autoComplete: "off" },
];

/** The accounts a 409 names as already holding the e-mail or the phone. */
function takenAccounts(error: unknown): ExistingAccount[] {
  if (!(error instanceof ApiError) || error.status !== 409) return [];
  const accounts = (error.issues as { accounts?: unknown } | undefined)?.accounts;
  return Array.isArray(accounts) ? (accounts as ExistingAccount[]) : [];
}

function issueTexts(error: unknown): string[] {
  if (!(error instanceof ApiError) || !Array.isArray(error.issues)) return [];
  return error.issues
    .map((issue) =>
      typeof issue === "object" && issue && "message" in issue
        ? String((issue as { message: unknown }).message)
        : "",
    )
    .filter(Boolean);
}

/**
 * Makes a sign-in account for someone who has none: given and family name,
 * e-mail and phone. The server generates the password; it is shown here once,
 * with the address to sign in at, to copy and pass on. When the e-mail or the
 * phone already has an account, those accounts are listed instead, each with
 * `useExisting` when the page can take it.
 */
export function NewAccountDialog({
  open,
  onOpenChange,
  title,
  description,
  initial,
  create,
  existingAction,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  /** Starts the form, e.g. from what the search was. */
  initial?: Partial<NewAccountInput>;
  create: (input: NewAccountInput) => Promise<SignInCredentials>;
  /** What to do with an account that already exists; null when it cannot be used here. */
  existingAction?: (account: ExistingAccount) => { label: string; run: () => void } | null;
}) {
  const [form, setForm] = useState<NewAccountInput>(EMPTY);
  const [pending, setPending] = useState(false);
  const [messages, setMessages] = useState<string[]>([]);
  const [taken, setTaken] = useState<ExistingAccount[]>([]);
  const [credentials, setCredentials] = useState<SignInCredentials | null>(null);

  useEffect(() => {
    if (!open) return;
    setForm({ ...EMPTY, ...initial });
    setMessages([]);
    setTaken([]);
    setCredentials(null);
    // Start over on opening only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const missing = FIELDS.some(({ key }) => !form[key].trim());

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (missing || pending) return;
    setPending(true);
    setMessages([]);
    setTaken([]);
    try {
      setCredentials(
        await create({
          givenName: form.givenName.trim(),
          familyName: form.familyName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
        }),
      );
    } catch (error) {
      const accounts = takenAccounts(error);
      setTaken(accounts);
      const issues = issueTexts(error);
      setMessages(
        issues.length > 0
          ? issues
          : [error instanceof ApiError ? error.message : "Профилът не бе създаден. Опитайте отново."],
      );
    } finally {
      setPending(false);
    }
  }

  const signInUrl = window.location.origin;
  async function copy() {
    if (!credentials) return;
    try {
      await navigator.clipboard.writeText(credentialsText(credentials, signInUrl));
      toast.success("Данните за вход са копирани");
    } catch {
      toast.error("Не можах да копирам. Препишете данните.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // With the password on screen, only „Готово“ (or the ✕) closes it.
        onInteractOutside={(e) => credentials && e.preventDefault()}
        onEscapeKeyDown={(e) => credentials && e.preventDefault()}
      >
        {credentials ? (
          <>
            <DialogHeader>
              <DialogTitle>Профилът е създаден</DialogTitle>
              <DialogDescription>
                Предайте данните за вход на човека. Паролата се показва само сега:
                копирайте я, преди да затворите.
              </DialogDescription>
            </DialogHeader>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-lg border bg-muted/40 p-3 text-sm">
              <dt className="text-muted-foreground">Име</dt>
              <dd className="break-words font-medium">{credentials.name}</dd>
              <dt className="text-muted-foreground">Адрес за вход</dt>
              <dd className="break-all">{signInUrl}</dd>
              <dt className="text-muted-foreground">Имейл</dt>
              <dd className="break-all">{credentials.email}</dd>
              <dt className="text-muted-foreground">Телефон</dt>
              <dd>{displayPhone(credentials.phone)}</dd>
              <dt className="text-muted-foreground">Парола</dt>
              <dd className="font-mono text-base font-semibold tracking-wider">
                {credentials.password}
              </dd>
            </dl>
            <p className="text-xs text-muted-foreground">
              Влиза се с имейла или телефона и паролата.
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={() => void copy()}>
                <Copy /> Копирай
              </Button>
              <Button onClick={() => onOpenChange(false)}>Готово</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </DialogHeader>

            {messages.length > 0 ? (
              <div
                className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
                role="alert"
              >
                {messages.map((message) => (
                  <p key={message} className="text-destructive">
                    {message}
                  </p>
                ))}
                {taken.length > 0 ? (
                  <ul className="space-y-2">
                    {taken.map((account) => {
                      const action = existingAction?.(account) ?? null;
                      return (
                        <li
                          key={account.subject}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-background p-2"
                        >
                          <span className="min-w-0 break-words">
                            <span className="block font-medium">
                              {account.name ?? "Без име"}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                              {[account.email, displayPhone(account.phone)]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                          {action ? (
                            <Button type="button" size="sm" variant="outline" onClick={action.run}>
                              {action.label}
                            </Button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              {FIELDS.map(({ key, label, type, autoComplete }) => (
                <div key={key} className="grid gap-1.5">
                  <Label htmlFor={`new-account-${key}`}>{label}</Label>
                  <Input
                    id={`new-account-${key}`}
                    type={type}
                    autoComplete={autoComplete}
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    className="h-11 sm:h-9"
                  />
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Всички полета са задължителни. Паролата (12 знака) се създава
              автоматично и се показва след създаването.
            </p>

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                Отказ
              </Button>
              <Button type="submit" disabled={missing || pending}>
                <KeyRound /> {pending ? "Създаване…" : "Създай профил"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
