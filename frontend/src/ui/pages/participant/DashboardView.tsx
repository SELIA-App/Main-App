import { Link } from "@tanstack/react-router";
import { ArrowRight, Pencil, Plus } from "lucide-react";
import type { EventDto, RegistrationStatus } from "@/core/entities";
import { Display, Eyebrow, SectionLabel } from "@/ui/components/ui/typography";
import { Button } from "@/ui/components/ui/button";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { StatusTrack } from "@/ui/pages/participant/StatusTrack";
import { cn } from "@/lib/utils";

/**
 * Presentational participant dashboard. Data comes in as props so it can be
 * driven by real hooks (DashboardPage) or sample data (the /preview route).
 */
export interface DashboardRegItem {
  eventId: string;
  eventName: string;
  code: string;
  status: RegistrationStatus;
  attended: boolean;
  categoryLabel: string | null;
  roleLabel: string;
}

export interface DashboardViewProps {
  name: string;
  registrations: DashboardRegItem[];
  openEvents: Pick<EventDto, "id" | "name" | "slug" | "status">[];
}

export function DashboardView({
  name,
  registrations,
  openEvents,
}: DashboardViewProps) {
  const confirmed = registrations.filter((r) => r.status === "confirmed").length;
  const active = registrations.filter((r) => r.status !== "cancelled").length;

  return (
    <div className="space-y-10">
      {/* Hero band */}
      <header className="border-b pb-8">
        <Eyebrow>Табло</Eyebrow>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-6">
          <Display className="max-w-xl">
            {name ? `Здравейте, ${name}` : "Моите регистрации"}
          </Display>
          <Button asChild size="xl">
            <Link to="/register">
              <Plus /> Нова регистрация
            </Link>
          </Button>
        </div>
        {registrations.length > 0 && (
          <p className="mt-5 text-sm text-muted-foreground">
            <span className="font-bold text-foreground">{active}</span> активни
            регистрации
            <span className="mx-2 text-border">·</span>
            <span className="font-bold text-[var(--success)]">
              {confirmed}
            </span>{" "}
            потвърдени
          </p>
        )}
      </header>

      {/* Asymmetric hub: registrations (wide) + open events (rail) */}
      <div className="grid gap-8 lg:grid-cols-[1.7fr_1fr]">
        <section className="space-y-4">
          <SectionLabel className="text-muted-foreground">
            Моите регистрации
          </SectionLabel>

          {registrations.length === 0 ? (
            <EmptyState
              title="Още нямате регистрации"
              description="Изберете събитие отдясно, за да се запишете."
            />
          ) : (
            <div className="space-y-4">
              {registrations.map((r) => (
                <RegistrationCard key={r.eventId} reg={r} />
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <SectionLabel className="text-muted-foreground">
            Запиши се за събитие
          </SectionLabel>
          {openEvents.length === 0 ? (
            <p className="rounded-xl border border-dashed bg-card/50 p-5 text-sm text-muted-foreground">
              Няма отворени събития в момента.
            </p>
          ) : (
            <div className="space-y-3">
              {openEvents.map((ev) => (
                <Link
                  key={ev.id}
                  to="/register"
                  className="group flex items-center justify-between gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/50"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold">{ev.name}</div>
                    <div className="mt-0.5 text-xs font-semibold uppercase tracking-[0.05em] text-[var(--success)]">
                      Отворено за записване
                    </div>
                  </div>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                </Link>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function RegistrationCard({ reg }: { reg: DashboardRegItem }) {
  const cancelled = reg.status === "cancelled";
  return (
    <div
      className={cn(
        "rounded-2xl border bg-card p-6 transition-shadow hover:shadow-[0_6px_24px_rgba(20,20,20,0.06)]",
        cancelled && "opacity-70",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-xl font-extrabold leading-tight tracking-[-0.01em]">
            {reg.eventName}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {[reg.categoryLabel, reg.roleLabel].filter(Boolean).join(" · ")}
            <span className="mx-2 text-border">·</span>
            <span className="font-mono">{reg.code}</span>
          </p>
        </div>
      </div>

      <div className="my-5">
        <StatusTrack status={reg.status} attended={reg.attended} />
      </div>

      <div className="flex items-center gap-2 border-t pt-4">
        <Button asChild size="sm">
          <Link to="/me/$eventId" params={{ eventId: reg.eventId }}>
            Отвори
          </Link>
        </Button>
        {!cancelled && (
          <Button asChild size="sm" variant="outline">
            <Link to="/me/$eventId" params={{ eventId: reg.eventId }}>
              <Pencil /> Редактирай
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
