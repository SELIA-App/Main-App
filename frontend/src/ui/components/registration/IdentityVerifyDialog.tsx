import { useEffect, useState } from "react";
import type { AccountSummary } from "@/core/entities";
import { ApiError } from "@/infrastructure/http/apiClient";
import { gateways } from "@/services/container";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Field } from "../Field";
import { Input } from "../ui/input";

type Method = "password" | "email" | "phone";

/**
 * Sensitive Account API changes (linking/unlinking an identity) require the
 * user to re-prove who they are. This dialog runs that step — by password or by
 * emailed code — and hands the resulting `verificationRecordId` back to the
 * caller, which uses it as the `logto-verification-id` on the actual change.
 */
export function IdentityVerifyDialog({
  open,
  onOpenChange,
  account,
  title,
  description,
  onVerified,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: AccountSummary;
  title: string;
  description?: string;
  /** Continuation run with the verified record id; dialog closes when it resolves. */
  onVerified: (verificationRecordId: string) => void | Promise<void>;
}) {
  const canPassword = account.hasPassword;
  const canEmail = !!account.primaryEmail;
  const canPhone = !!account.primaryPhone;

  const defaultMethod: Method = canPassword
    ? "password"
    : canEmail
      ? "email"
      : "phone";
  const [method, setMethod] = useState<Method>(defaultMethod);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codeVerificationId, setCodeVerificationId] = useState<string | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset transient state whenever the dialog (re)opens.
  useEffect(() => {
    if (open) {
      setMethod(defaultMethod);
      setPassword("");
      setCode("");
      setCodeVerificationId(null);
      setError(null);
      setBusy(false);
    }
  }, [open, defaultMethod]);

  const fail = ({ err, fallback }: { err: unknown; fallback: string }) =>
    setError(err instanceof ApiError ? err.message : fallback);

  async function finish(recordId: string) {
    await onVerified(recordId);
    onOpenChange(false);
  }

  async function submitPassword() {
    setBusy(true);
    setError(null);
    try {
      await finish(await gateways.account.verifyPassword({ password }));
    } catch (err) {
      fail({
        err,
        fallback: "Потвърждението е неуспешно. Проверете паролата си.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function sendCode() {
    const value =
      method === "email" ? account.primaryEmail : account.primaryPhone;
    if (!value || method === "password") return;
    setBusy(true);
    setError(null);
    try {
      setCodeVerificationId(
        await gateways.account.sendIdentifierVerificationCode({
          type: method,
          value,
        }),
      );
    } catch (err) {
      fail({
        err,
        fallback: "Кодът за потвърждение не можа да бъде изпратен.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function submitCode() {
    const value =
      method === "email" ? account.primaryEmail : account.primaryPhone;
    if (!value || method === "password" || !codeVerificationId) return;
    setBusy(true);
    setError(null);
    try {
      await finish(
        await gateways.account.verifyIdentifierCode({
          type: method,
          value,
          verificationId: codeVerificationId,
          code: code.trim(),
        }),
      );
    } catch (err) {
      fail({
        err,
        fallback: "Кодът не съвпада. Поискайте нов код и опитайте отново.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {description ?? "Потвърдете самоличността си преди промяната."}
          </DialogDescription>
        </DialogHeader>

        {!canPassword && !canEmail && !canPhone ? (
          <p className="text-sm text-muted-foreground">
            Профилът няма парола, потвърден имейл или телефон, с които да
            потвърдите самоличността си.
          </p>
        ) : method === "password" ? (
          <div className="grid gap-4">
            <Field label="Парола" htmlFor="verify-password">
              <Input
                id="verify-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) =>
                  e.key === "Enter" && password && submitPassword()
                }
              />
            </Field>
            {canEmail || canPhone ? (
              <button
                type="button"
                className="justify-self-start text-sm text-primary hover:underline"
                onClick={() => setMethod(canEmail ? "email" : "phone")}
              >
                Потвърди с код по {canEmail ? "имейл" : "SMS"}
              </button>
            ) : null}
          </div>
        ) : (
          <div className="grid gap-4">
            <p className="text-sm text-muted-foreground">
              Ще изпратим код до{" "}
              <strong data-ph-mask>
                {method === "email"
                  ? account.primaryEmail
                  : account.primaryPhone}
              </strong>
              .
            </p>
            {codeVerificationId ? (
              <Field label="Код за потвърждение" htmlFor="verify-code">
                <Input
                  id="verify-code"
                  inputMode="numeric"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && code && submitCode()}
                />
              </Field>
            ) : null}
            {canPassword ? (
              <button
                type="button"
                className="justify-self-start text-sm text-primary hover:underline"
                onClick={() => setMethod("password")}
              >
                Използвай парола
              </button>
            ) : null}
            {method === "email" && canPhone ? (
              <button
                type="button"
                className="justify-self-start text-sm text-primary hover:underline"
                onClick={() => {
                  setMethod("phone");
                  setCodeVerificationId(null);
                  setCode("");
                }}
              >
                Потвърди с код по SMS
              </button>
            ) : method === "phone" && canEmail ? (
              <button
                type="button"
                className="justify-self-start text-sm text-primary hover:underline"
                onClick={() => {
                  setMethod("email");
                  setCodeVerificationId(null);
                  setCode("");
                }}
              >
                Потвърди с код по имейл
              </button>
            ) : null}
          </div>
        )}

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Отказ
          </Button>
          {method === "password" ? (
            <Button onClick={submitPassword} disabled={busy || !password}>
              {busy ? "Потвърждаване…" : "Потвърди"}
            </Button>
          ) : !codeVerificationId ? (
            <Button
              onClick={sendCode}
              disabled={busy || (method === "email" ? !canEmail : !canPhone)}
            >
              {busy ? "Изпращане…" : "Изпрати код"}
            </Button>
          ) : (
            <Button onClick={submitCode} disabled={busy || !code}>
              {busy ? "Потвърждаване…" : "Потвърди"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
