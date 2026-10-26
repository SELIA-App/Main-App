import { useEffect, useState } from "react";
import {
  areIdentifierValuesEqual,
  toLogtoIdentifierValue,
  type AccountIdentifierType,
} from "@/core/entities";
import { ApiError } from "@/infrastructure/http/apiClient";
import { gateways } from "@/services/container";
import { Field } from "../Field";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const E164_PHONE_PATTERN = /^\+[1-9]\d{7,14}$/;

export function IdentifierChangeDialog({
  open,
  onOpenChange,
  type,
  currentValue,
  identityVerificationRecordId,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  type: AccountIdentifierType;
  currentValue: string | null;
  identityVerificationRecordId: string;
  onChanged: () => void | Promise<void>;
}) {
  const isEmail = type === "email";
  const [value, setValue] = useState("");
  const [code, setCode] = useState("");
  const [newVerificationId, setNewVerificationId] = useState<string | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValue("");
    setCode("");
    setNewVerificationId(null);
    setBusy(false);
    setError(null);
  }, [open, type]);

  const displayValue = value.trim();
  const identifierValue = toLogtoIdentifierValue({ type, value });
  const isValid = isEmail
    ? EMAIL_PATTERN.test(displayValue)
    : E164_PHONE_PATTERN.test(displayValue);
  const matchesCurrentValue =
    currentValue !== null &&
    areIdentifierValuesEqual({ type, first: value, second: currentValue });
  const canSendCode = isValid && !matchesCurrentValue;

  function fail({ reason, fallback }: { reason: unknown; fallback: string }) {
    setError(reason instanceof ApiError ? reason.message : fallback);
  }

  async function sendCode() {
    if (!canSendCode || newVerificationId) return;
    setBusy(true);
    setError(null);
    try {
      setNewVerificationId(
        await gateways.account.sendIdentifierVerificationCode({
          type,
          value: identifierValue,
        }),
      );
    } catch (reason) {
      fail({ reason, fallback: "Кодът не можа да бъде изпратен." });
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!newVerificationId) return;
    setBusy(true);
    setError(null);
    try {
      const verifiedIdentifierId = await gateways.account.verifyIdentifierCode({
        type,
        value: identifierValue,
        verificationId: newVerificationId,
        code: code.trim(),
      });
      await gateways.account.updatePrimaryIdentifier({
        type,
        value: identifierValue,
        identityVerificationRecordId,
        newIdentifierVerificationRecordId: verifiedIdentifierId,
      });
      await onChanged();
      onOpenChange(false);
    } catch (reason) {
      fail({ reason, fallback: "Промяната не можа да бъде запазена." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Промяна на {isEmail ? "имейл" : "телефон"}</DialogTitle>
          <DialogDescription>
            {newVerificationId ? (
              <>
                Въведете кода, изпратен до{" "}
                <span data-ph-mask>{displayValue}</span>.
              </>
            ) : (
              `Новият ${isEmail ? "имейл" : "телефон"} ще бъде запазен след потвърждение с код.`
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <Field
            label={isEmail ? "Нов имейл" : "Нов телефон"}
            htmlFor="new-identifier"
            hint={
              isEmail
                ? undefined
                : "Използвайте международен формат, например +359888123456."
            }
          >
            <Input
              id="new-identifier"
              type={isEmail ? "email" : "tel"}
              autoComplete={isEmail ? "email" : "tel"}
              placeholder={isEmail ? "name@example.com" : "+359888123456"}
              value={value}
              disabled={busy || newVerificationId !== null}
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={(event) =>
                event.key === "Enter" &&
                canSendCode &&
                !newVerificationId &&
                sendCode()
              }
            />
          </Field>
          {value && !isValid ? (
            <p className="text-sm text-destructive">
              Въведете валиден{" "}
              {isEmail ? "имейл адрес" : "телефон в международен формат"}.
            </p>
          ) : matchesCurrentValue ? (
            <p className="text-sm text-destructive">
              Новият {isEmail ? "имейл" : "телефон"} съвпада с текущия.
            </p>
          ) : null}
          {newVerificationId ? (
            <Field label="Код за потвърждение" htmlFor="new-identifier-code">
              <Input
                id="new-identifier-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                onKeyDown={(event) =>
                  event.key === "Enter" && code.trim() && save()
                }
              />
            </Field>
          ) : null}
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Отказ
          </Button>
          {newVerificationId ? (
            <Button onClick={save} disabled={busy || !code.trim()}>
              {busy ? "Потвърждаване…" : "Потвърди и запази"}
            </Button>
          ) : (
            <Button onClick={sendCode} disabled={busy || !canSendCode}>
              {busy ? "Изпращане…" : "Изпрати код"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
