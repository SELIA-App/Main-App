import { useState, type ReactNode } from "react";
import {
  CANCELLATION_REASON_MAX_LENGTH,
  CANCELLATION_REASON_INPUT_MAX_LENGTH,
  getCancellationReasonError,
  isCancelledRegistrationStatus,
  type RegistrationStatus,
} from "@/core/entities";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Label } from "@/ui/components/ui/label";
import { LogoMark } from "@/ui/components/Logo";
import { Textarea } from "@/ui/components/ui/textarea";
import { Eyebrow, PageTitle } from "@/ui/components/ui/typography";
import { StatusTrack } from "@/ui/pages/participant/StatusTrack";

export interface DetailRow {
  label: string;
  value: string | null;
}

export interface DetailSection {
  key: string;
  title: string;
  rows: DetailRow[];
}

export interface RegistrationDetailViewProps {
  eventName: string;
  code: string;
  status: RegistrationStatus;
  attended: boolean;
  cancellationAllowed?: boolean;
  sections: DetailSection[];
  back?: ReactNode;
  /** A link to the participant's programme; omitted while it is not available. */
  scheduleLink?: ReactNode;
  cancelling?: boolean;
  onCancel?: (reason: string) => void;
}

export function RegistrationDetailView({
  eventName,
  code,
  status,
  attended,
  cancellationAllowed = true,
  sections,
  back,
  scheduleLink,
  cancelling = false,
  onCancel,
}: RegistrationDetailViewProps) {
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [reason, setReason] = useState("");
  const trimmedReason = reason.trim();
  const reasonError = reason.length > 0 ? getCancellationReasonError(reason) : null;

  return (
    <div className="registration-detail space-y-7">
      {back && <div className="registration-detail-back">{back}</div>}

      <header className="registration-heading space-y-3">
        <Eyebrow>Моята регистрация</Eyebrow>
        <PageTitle className="max-w-4xl leading-tight">{eventName}</PageTitle>
        <p className="text-sm sm:text-base">Детайли за участието и статус на регистрацията.</p>
        {scheduleLink && <div>{scheduleLink}</div>}
      </header>

      <div className="registration-wizard registration-detail-panel rounded-2xl border">
        <div className="flex flex-col lg:flex-row">
          <aside className="registration-steps registration-detail-sidebar p-6 lg:w-64 lg:shrink-0 lg:p-7">
            <div className="registration-detail-reference">
              <div className="registration-detail-logo">
                <LogoMark className="registration-detail-logo-mark" />
                <span>SELIA</span>
              </div>
              <div className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                Референтен №
              </div>
              <div className="mt-2 break-words font-sans text-2xl font-black tracking-wide" data-ph-mask>
                {code}
              </div>
            </div>
            <div className="registration-detail-status mt-6 border-t pt-6">
              <h2 className="mb-5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Статус</h2>
              <StatusTrack status={status} attended={attended} />
            </div>
          </aside>

          <div className="registration-detail-info relative min-w-0 flex-1 bg-card p-6 lg:p-10">
            {sections.map((section) => (
              <section
                key={section.key}
                aria-labelledby={`detail-section-${section.key}`}
                className="registration-detail-section"
              >
                <h2 id={`detail-section-${section.key}`} className="mb-5 text-xl font-extrabold tracking-tight">
                  {section.title}
                </h2>
                <dl className="divide-y">
                  {section.rows
                    .filter((r) => r.value)
                    .map((r) => (
                      <div
                        key={r.label}
                        className="grid gap-1.5 py-3.5 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-6"
                      >
                        <dt className="text-sm text-muted-foreground">{r.label}</dt>
                        <dd className="min-w-0 break-words font-medium sm:text-right" data-ph-mask>{r.value}</dd>
                      </div>
                    ))}
                </dl>
              </section>
            ))}

            {!isCancelledRegistrationStatus(status) && cancellationAllowed && (
              <div className="border-t pt-6">
                <Button
                  variant="destructive"
                  className="min-h-11 w-full whitespace-normal sm:w-auto"
                  onClick={() => setCancelDialogOpen(true)}
                  disabled={cancelling}
                >
                  {cancelling ? "Отказване…" : "Откажи регистрацията"}
                </Button>
              </div>
            )}

            {!isCancelledRegistrationStatus(status) && !cancellationAllowed && (
              <p className="border-t pt-6 text-sm text-muted-foreground">
                Отказът е недостъпен след края на регистрационния период.
              </p>
            )}
          </div>
        </div>
      </div>

      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Отказ на регистрацията</DialogTitle>
            <DialogDescription>
              Потвърдете отказа и посочете причина. Тя ще бъде видима за организаторите.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="participant-cancellation-reason">
              Причина за отказа
            </Label>
            <Textarea
              id="participant-cancellation-reason"
              value={reason}
              maxLength={CANCELLATION_REASON_INPUT_MAX_LENGTH}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Напишете причината…"
              disabled={cancelling}
              aria-invalid={Boolean(reasonError)}
              aria-describedby="participant-cancellation-reason-message"
            />
            <p
              id="participant-cancellation-reason-message"
              className={reasonError ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
            >
              {reasonError ??
                `Въведете причина от 3 до ${CANCELLATION_REASON_MAX_LENGTH} символа на кирилица.`}
            </p>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCancelDialogOpen(false)}
              disabled={cancelling}
            >
              Назад
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={cancelling || Boolean(getCancellationReasonError(trimmedReason))}
              onClick={() => {
                onCancel?.(trimmedReason);
                setCancelDialogOpen(false);
              }}
            >
              {cancelling ? "Отказване…" : "Потвърди отказа"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
