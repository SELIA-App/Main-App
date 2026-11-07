import {
  ArrowRight,
  ExternalLink,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Principal } from "@/core/entities";
import { ApiError } from "@/infrastructure/http/apiClient";
import { Button } from "@/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { subdomainHref } from "@/ui/hooks/useSubdomain";
import {
  getAccessibleBackofficeModules,
  getBackofficeModule,
  type BackofficeModuleId,
} from "@/ui/lib/backofficeModules";
import { Eyebrow } from "@/ui/components/ui/typography";
import { useAuth } from "@/ui/hooks/useAuth";

type BackofficeAccessScreenProps = (
  | { state: "loading" }
  | { state: "login"; onLogin: () => void }
  | { state: "no-access" }
  | {
      state: "module-denied";
      moduleId: BackofficeModuleId;
      principal: Principal;
    }
  | {
      state: "error";
      error: unknown;
      onRetry: () => void;
      onLogin: () => void;
      retrying?: boolean;
    }) & { contained?: boolean };

export function BackofficeAccessScreen(props: BackofficeAccessScreenProps) {
  if (props.state === "loading") {
    return (
      <section
        className="mx-auto w-full max-w-xl"
        aria-label="Проверка на достъпа"
        aria-busy="true"
      >
        <Card className="overflow-hidden border-border/80 shadow-lg shadow-foreground/5">
          <div className="h-1.5 bg-gradient-to-r from-primary via-destructive to-brand-gold" />
          <CardContent className="space-y-5 p-7 sm:p-9">
            <Skeleton className="size-12 rounded-2xl" />
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-9 w-3/4" />
            <Skeleton className="h-16 w-full" />
          </CardContent>
        </Card>
      </section>
    );
  }

  if (props.state === "error") {
    if (props.error instanceof ApiError && props.error.status === 401) {
      return (
        <AccessCard
          contained={props.contained}
          showDashboardLink={false}
          icon={KeyRound}
          eyebrow="ВХОД В ПРОФИЛА"
          title="Входът ви не може да бъде потвърден"
          description="Не получихме валиден достъп до BackOffice от текущата сесия. Влезте отново в акаунта си."
        >
          <Button onClick={props.onLogin}>
            Влез отново
            <ArrowRight />
          </Button>
        </AccessCard>
      );
    }
    return (
      <AccessCard
        contained={props.contained}
        showDashboardLink={false}
        icon={RefreshCw}
        eyebrow="ВРЪЗКА С ПРОФИЛА"
        title="Достъпът не може да бъде проверен"
        description="Възникна проблем при зареждането на профила ви. Опитайте отново след малко."
      >
        <Button onClick={props.onRetry} disabled={props.retrying}>
          <RefreshCw className={props.retrying ? "animate-spin" : undefined} />
          {props.retrying ? "Проверяваме…" : "Опитай отново"}
        </Button>
      </AccessCard>
    );
  }

  if (props.state === "login") {
    return (
      <AccessCard
        contained={props.contained}
        showDashboardLink={false}
        icon={KeyRound}
        eyebrow="BACKOFFICE"
        title="Влезте в профила си"
        description="Влезте в акаунта си, за да имате достъп до модулите."
      >
        <Button size="lg" onClick={props.onLogin}>
          Влез
          <ArrowRight />
        </Button>
      </AccessCard>
    );
  }

  if (props.state === "no-access") {
    return (
      <AccessCard
        contained={props.contained}
        danger
        showDashboardLink={false}
        icon={ShieldAlert}
        eyebrow="BACKOFFICE"
        title="Нямате достъп до тези функции."
        description="Можете да продължите към сайта на SELIA или към регистрация за събитие."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Button asChild variant="outline" className="h-auto justify-between py-3">
            <a href="https://example.org" target="_blank" rel="noreferrer">
              Към example.org
              <ExternalLink />
            </a>
          </Button>
          <Button asChild className="h-auto justify-between py-3">
            <a
              href={subdomainHref("portal", "/me")}
              target="_blank"
              rel="noreferrer"
            >
              Към регистрация
              <ArrowRight />
            </a>
          </Button>
        </div>
      </AccessCard>
    );
  }

  const deniedModule = getBackofficeModule(props.moduleId);
  const availableModules = getAccessibleBackofficeModules(props.principal);

  // A module-specific state only makes sense when the caller has somewhere
  // else in BackOffice they can go. Otherwise show the standard no-access page.
  if (!availableModules.length) {
    return <BackofficeAccessScreen state="no-access" contained={props.contained} />;
  }

  return (
    <AccessCard
      contained={props.contained}
      danger
      icon={LockKeyhole}
      eyebrow="ОГРАНИЧЕН ДОСТЪП"
      title={`Нямате достъп до модул „${deniedModule.shortLabel}“.`}
      description="Този модул не е включен в правата на профила ви. Имате достъп до следните модули:"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {availableModules.map(({ id, label, entry, icon: Icon, accent }) => (
          <Link
            key={id}
            to={entry()}
            // Each module in its own colour, as in the module rail.
            data-accent={accent}
            className="group flex min-h-16 items-center gap-3 rounded-xl border bg-background px-4 py-3 transition-colors hover:border-primary/40 hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 text-sm font-semibold leading-snug">
              {label}
            </span>
            <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
          </Link>
        ))}
      </div>
    </AccessCard>
  );
}

function AccessCard({
  contained = false,
  icon: Icon,
  eyebrow,
  title,
  description,
  danger = false,
  showDashboardLink = true,
  children,
}: {
  contained?: boolean;
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  description: string;
  danger?: boolean;
  showDashboardLink?: boolean;
  children: ReactNode;
}) {
  const { isAuthenticated, logout } = useAuth();

  return (
    <section
      className={`mx-auto flex w-full max-w-xl items-center justify-center py-8 ${
        contained ? "" : "min-h-[calc(100svh-5rem)]"
      }`}
      aria-live="polite"
    >
      <Card
        className={`w-full overflow-hidden shadow-xl shadow-foreground/5 ${
          danger
            ? "border-destructive/40 shadow-destructive/10 ring-1 ring-destructive/20"
            : "border-border/80"
        }`}
      >
        <div
          className={
            danger
              ? "h-1.5 bg-destructive"
              : "h-1.5 bg-gradient-to-r from-primary via-destructive to-brand-gold"
          }
        />
        <CardHeader className="gap-4 p-7 pb-0 sm:p-9 sm:pb-0">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive ring-1 ring-destructive/10">
            <Icon className="size-6" aria-hidden="true" />
          </span>
          <div className="space-y-2">
            <Eyebrow className="text-primary">{eyebrow}</Eyebrow>
            <CardTitle className="text-2xl leading-tight tracking-tight sm:text-3xl">
              {title}
            </CardTitle>
            <CardDescription className="max-w-prose text-base leading-relaxed">
              {description}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-7 pt-6 sm:p-9 sm:pt-7">
          {children}
          <div className="mt-6 flex flex-wrap justify-end gap-2 border-t pt-4">
            {showDashboardLink ? (
              <Button asChild variant="ghost" size="sm">
                <Link to="/">
                  <LayoutDashboard className="size-4" />
                  Към таблото
                </Link>
              </Button>
            ) : null}
            {isAuthenticated ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => logout()}
                aria-label="Изход"
              >
                <LogOut className="size-4" />
                Изход
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
