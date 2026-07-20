import { Check, Clock, X } from "lucide-react";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Button } from "@/ui/components/ui/button";
import { EmptyState } from "@/ui/components/ui/empty-state";

export interface AdmissionItem {
  id: string;
  name: string;
  category: string;
  role: string;
  submitted: string;
}

/**
 * Admission as a focused review queue — one card per pending registration with
 * prominent Admit / Reject actions, instead of a dense table.
 */
export function AdminAdmissionView({ pending }: { pending: AdmissionItem[] }) {
  return (
    <div>
      <PageHeader
        eyebrow="Event"
        title="Admission"
        description="Review pending registrations and admit or reject each."
        actions={
          <span className="inline-flex items-center gap-2 rounded-full bg-[color-mix(in_oklab,var(--warning)_16%,transparent)] px-3 py-1 text-sm font-bold text-[var(--warning)]">
            <Clock className="size-4" /> {pending.length} waiting
          </span>
        }
      />

      {pending.length === 0 ? (
        <EmptyState
          icon={Check}
          title="All caught up"
          description="No registrations are waiting for review."
        />
      ) : (
        <div className="mx-auto flex max-w-2xl flex-col gap-3">
          {pending.map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center gap-4 rounded-2xl border bg-card p-5"
            >
              <div className="min-w-0 flex-1">
                <div className="text-lg font-extrabold leading-tight">
                  {a.name}
                </div>
                <div className="mt-1 text-sm text-muted-foreground">
                  {a.category} · {a.role}
                  <span className="mx-2 text-border">·</span>
                  подадена {a.submitted}
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline">
                  <X /> Reject
                </Button>
                <Button size="sm">
                  <Check /> Admit
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
