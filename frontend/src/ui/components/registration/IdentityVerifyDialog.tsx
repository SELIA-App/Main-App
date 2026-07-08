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

type Method = "password" | "email";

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

  const [method, setMethod] = useState<Method>(canPassword ? "password" : "email");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codeVerificationId, setCodeVerificationId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset transient state whenever the dialog (re)opens.
  useEffect(() => {
    if (open) {
      setMethod(canPassword ? "password" : "email");
      setPassword("");
      setCode("");
      setCodeVerificationId(null);
      setError(null);
      setBusy(false);
    }
  }, [open, canPassword]);

  const fail = (err: unknown, fallback: string) =>
    setError(err instanceof ApiError ? err.message : fallback);

  async function finish(recordId: string) {
    await onVerified(recordId);
    onOpenChange(false);
  }

  async function submitPassword() {
    setBusy(true);
    setError(null);
    try {
      await finish(await gateways.account.verifyPassword(password));
    } catch (err) {
      fail(err, "Verification failed. Check your password and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function sendCode() {
    if (!account.primaryEmail) return;
    setBusy(true);
    setError(null);
    try {
      setCodeVerificationId(
        await gateways.account.sendEmailVerificationCode(account.primaryEmail),
      );
    } catch (err) {
      fail(err, "Could not send the verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function submitCode() {
    if (!account.primaryEmail || !codeVerificationId) return;
    setBusy(true);
    setError(null);
    try {
      await finish(
        await gateways.account.verifyEmailCode({
          email: account.primaryEmail,
          verificationId: codeVerificationId,
          code: code.trim(),
        }),
      );
    } catch (err) {
      fail(err, "That code didn't match. Request a new one and try again.");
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
            {description ?? "Confirm it's you before changing sign-in methods."}
          </DialogDescription>
        </DialogHeader>

        {!canPassword && !canEmail ? (
          <p className="text-sm text-muted-foreground">
            Your account has no password or verified email to confirm your
            identity with. Add one in the Logto account center first.
          </p>
        ) : method === "password" ? (
          <div className="grid gap-4">
            <Field label="Password" htmlFor="verify-password">
              <Input
                id="verify-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && password && submitPassword()}
              />
            </Field>
            {canEmail ? (
              <button
                type="button"
                className="justify-self-start text-sm text-primary hover:underline"
                onClick={() => setMethod("email")}
              >
                Verify by email code instead
              </button>
            ) : null}
          </div>
        ) : (
          <div className="grid gap-4">
            <p className="text-sm text-muted-foreground">
              We'll send a code to <strong>{account.primaryEmail}</strong>.
            </p>
            {codeVerificationId ? (
              <Field label="Verification code" htmlFor="verify-code">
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
                Use password instead
              </button>
            ) : null}
          </div>
        )}

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          {method === "password" ? (
            <Button onClick={submitPassword} disabled={busy || !password}>
              {busy ? "Verifying…" : "Verify"}
            </Button>
          ) : !codeVerificationId ? (
            <Button onClick={sendCode} disabled={busy || !canEmail}>
              {busy ? "Sending…" : "Send code"}
            </Button>
          ) : (
            <Button onClick={submitCode} disabled={busy || !code}>
              {busy ? "Verifying…" : "Verify"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
