import { useState, type ReactNode } from "react";
import type { RegistrationStatus } from "@/core/entities";
import { isCancelledRegistrationStatus } from "@/core/entities";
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
import { SectionCard } from "@/ui/components/ui/section-card";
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
  cancelling = false,
  onCancel,
}: RegistrationDetailViewProps) {
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [reason, setReason] = useState("");
  const trimmedReason = reason.trim();

  return (
    <div className="space-y-6">
      {back}

      {/* Status header — reference + track in one band */}
      <header className="rounded-2xl border bg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Eyebrow>Регистрация</Eyebrow>
            <PageTitle className="mt-2">{eventName}</PageTitle>
          </div>
          <div className="text-right">
            <div className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
              Референтен №
            </div>
            <div className="font-mono text-lg font-black tracking-wide">
              {code}
            </div>
          </div>
        </div>
        <div className="mt-6 border-t pt-5">
          <StatusTrack status={status} attended={attended} />
        </div>
      </header>

      {sections.map((section) => (
        <SectionCard key={section.key} title={section.title}>
          <dl className="divide-y">
            {section.rows
              .filter((r) => r.value)
              .map((r) => (
                <div
                  key={r.label}
                  className="flex items-center justify-between gap-6 py-3 first:pt-0 last:pb-0"
                >
                  <dt className="text-sm text-muted-foreground">{r.label}</dt>
                  <dd className="text-right font-medium">{r.value}</dd>
                </div>
              ))}
          </dl>
        </SectionCard>
      ))}

      {!isCancelledRegistrationStatus(status) && cancellationAllowed && (
        <div className="pt-2">
          <Button
            variant="outline"
            onClick={() => setCancelDialogOpen(true)}
            disabled={cancelling}
          >
            {cancelling ? "Отказване…" : "Откажи регистрацията"}
          </Button>
        </div>
      )}

      {!isCancelledRegistrationStatus(status) && !cancellationAllowed && (
        <p className="text-sm text-muted-foreground">
          Отказът е недостъпен след края на регистрационния период.
        </p>
      )}

      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Отказ на регистрацията</DialogTitle>
            <DialogDescription>
              Потвърдете отказа и посочете причина. Тя ще бъде видима за
              организаторите.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="participant-cancellation-reason">
              Причина за отказа
            </Label>
            <Textarea
              id="participant-cancellation-reason"
              value={reason}
              maxLength={1000}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Напишете причината…"
              disabled={cancelling}
            />
            <p className="text-xs text-muted-foreground">
              Въведете поне 3 символа.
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
              disabled={cancelling || trimmedReason.length < 3}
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
