import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import type { RegistrationStatus } from "@/core/entities";
import { Button } from "@/ui/components/ui/button";
import { SectionCard } from "@/ui/components/ui/section-card";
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
  sections: DetailSection[];
  back?: ReactNode;
  onEditSection?: (key: string) => void;
  onCancel?: () => void;
  /** Section key currently in edit mode (its rows are replaced by `renderEdit`). */
  editingKey?: string | null;
  /** Rendered in place of a section's rows while it is being edited. */
  renderEdit?: (key: string) => ReactNode;
}

export function RegistrationDetailView({
  eventName,
  code,
  status,
  attended,
  sections,
  back,
  onEditSection,
  onCancel,
  editingKey,
  renderEdit,
}: RegistrationDetailViewProps) {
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

      {/* Per-section panels, each independently editable */}
      {sections.map((section) => {
        const editing = editingKey === section.key;
        return (
          <SectionCard
            key={section.key}
            title={section.title}
            actions={
              editing ? undefined : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onEditSection?.(section.key)}
                >
                  <Pencil /> Редактирай
                </Button>
              )
            }
          >
            {editing && renderEdit ? (
              renderEdit(section.key)
            ) : (
              <dl className="divide-y">
                {section.rows
                  .filter((r) => r.value)
                  .map((r) => (
                    <div
                      key={r.label}
                      className="flex items-center justify-between gap-6 py-3 first:pt-0 last:pb-0"
                    >
                      <dt className="text-sm text-muted-foreground">
                        {r.label}
                      </dt>
                      <dd className="text-right font-medium">{r.value}</dd>
                    </div>
                  ))}
              </dl>
            )}
          </SectionCard>
        );
      })}

      {status !== "cancelled" && (
        <div className="pt-2">
          <Button variant="outline" onClick={onCancel}>
            Откажи регистрацията
          </Button>
        </div>
      )}
    </div>
  );
}
