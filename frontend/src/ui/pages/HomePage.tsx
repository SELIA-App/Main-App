import { Link, Navigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ArrowRight, LogOut } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  getAccessibleBackofficeModules,
  type BackofficeModule,
} from "@/ui/lib/backofficeModules";
import { BackofficeAccessScreen } from "@/ui/components/BackofficeAccessScreen";
import { useMe } from "@/application/me";
import { useSelectedEvent } from "@/application/selectedEvent";
import { Logo } from "../components/Logo";
import { Eyebrow, Lead } from "../components/ui/typography";
import { useAuth } from "../hooks/useAuth";
import { Button } from "../components/ui/button";
import { soleOperationalModule } from "../lib/guideAccess";

export function HomePage() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const me = useMe(isAuthenticated);
  const accessibleModules = getAccessibleBackofficeModules(me.data);
  const selected = useSelectedEvent(isAuthenticated && accessibleModules.length > 0);

  if (isAuthLoading) {
    return <AccessHomeFrame><BackofficeAccessScreen state="loading" contained /></AccessHomeFrame>;
  }
  if (!isAuthenticated) {
    return (
      <AccessHomeFrame>
        <BackofficeAccessScreen state="login" onLogin={() => login("/")} contained />
      </AccessHomeFrame>
    );
  }
  if (me.isLoading) {
    return <AccessHomeFrame><BackofficeAccessScreen state="loading" contained /></AccessHomeFrame>;
  }
  if (me.isError) {
    return (
      <AccessHomeFrame>
        <BackofficeAccessScreen
          state="error"
          error={me.error}
          onRetry={() => void me.refetch()}
          onLogin={() => login("/")}
          retrying={me.isFetching}
          contained
        />
      </AccessHomeFrame>
    );
  }
  if (accessibleModules.length === 0) {
    return <AccessHomeFrame><BackofficeAccessScreen state="no-access" contained /></AccessHomeFrame>;
  }

  // One module only: skip the dashboard and open it. An event-bound module
  // shows the shared picker, which selects the only allowed event itself.
  const module = soleOperationalModule(accessibleModules);
  if (module) {
    return (
      <Navigate
        to={module.entry(module.eventBound ? selected.slug : undefined)}
        replace
      />
    );
  }

  return (
    <HomeFrame>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {accessibleModules.map((module) => (
          <ModuleCard
            key={module.id}
            to={module.entry(module.eventBound ? selected.slug : undefined)}
            title={module.label}
            description={module.description}
            icon={module.icon}
            accent={module.accent}
          />
        ))}
      </div>
    </HomeFrame>
  );
}

function AccessHomeFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-svh bg-background">
      <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-primary via-destructive to-brand-gold" />
      <div className="mx-auto grid min-h-svh w-full max-w-5xl grid-rows-[1fr_auto_1fr] px-4 sm:px-6">
        <header className="flex flex-col items-center gap-4 self-start pt-8 text-center">
          <Logo />
          <div className="space-y-3">
            <Eyebrow className="text-primary">РАБОТНО ПРОСТРАНСТВО</Eyebrow>
            <p className="text-sm text-muted-foreground">
              BackOffice · достъп за екипа и журито
            </p>
          </div>
        </header>
        <main className="w-full">{children}</main>
        <div aria-hidden="true" />
      </div>
    </div>
  );
}

function HomeFrame({
  children,
}: {
  children: ReactNode;
}) {
  const { isAuthenticated, logout } = useAuth();

  return (
    <div className="min-h-svh bg-background">
      <div className="h-1.5 w-full bg-gradient-to-r from-primary via-destructive to-brand-gold" />
      <div className="mx-auto flex w-full max-w-5xl justify-end px-4 pt-4 sm:px-6">
        {isAuthenticated ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => logout()}
            aria-label="Изход"
          >
            <LogOut className="size-4" />
            <span>Изход</span>
          </Button>
        ) : null}
      </div>
      <main className="mx-auto flex w-full max-w-5xl flex-col px-4 py-8 sm:py-12">
        <header className="mb-12 flex flex-col items-center gap-4 text-center">
          <Logo />
          <div className="space-y-3">
            <Eyebrow className="text-primary">РАБОТНО ПРОСТРАНСТВО</Eyebrow>
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
              Изберете модул
            </h1>
            <Lead className="mx-auto max-w-xl text-base">
              Тук са само модулите, до които имате достъп. Отворете този,
              който ви трябва.
            </Lead>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}

function ModuleCard({
  to,
  title,
  description,
  icon: Icon,
  accent,
}: {
  to: string;
  title: string;
  description: string;
  icon: LucideIcon;
  accent: BackofficeModule["accent"];
}) {
  return (
    <Link
      to={to}
      data-accent={accent}
      className="group relative flex min-h-56 flex-col overflow-hidden rounded-2xl border border-border/80 bg-card p-7 text-card-foreground shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <span className="absolute inset-x-0 top-0 h-1.5 bg-primary" />
      <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-accent text-primary">
        <Icon className="size-7" aria-hidden="true" />
      </span>
      <div className="mt-5 flex flex-1 flex-col">
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          {title}
        </h2>
        <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>
      <span className="mt-6 inline-flex shrink-0 items-center gap-2 font-semibold text-primary">
        Отвори модула
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
      </span>
    </Link>
  );
}
