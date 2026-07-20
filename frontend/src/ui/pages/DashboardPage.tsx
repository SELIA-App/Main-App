import { Link } from "@tanstack/react-router";
import { ChevronRight, Inbox, LogIn, Plus } from "lucide-react";
import { useMyProfile } from "@/application/me";
import { useMyRegistrations } from "@/application/registrations";
import { REGISTRATION_STATUS_LABELS } from "@/core/entities";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { RegistrationLayout } from "@/ui/components/RegistrationLayout";
import { registrationStatusBadgeVariant } from "@/ui/components/registration/statusBadge";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useAuth } from "@/ui/hooks/useAuth";

export function DashboardPage() {
  const { isAuthenticated, login } = useAuth();
  const profile = useMyProfile(isAuthenticated);
  const regs = useMyRegistrations(isAuthenticated);
  const firstName = profile.data?.givenName || profile.data?.name || "";

  return (
    <RegistrationLayout>
      <PageHeader
        eyebrow="Табло"
        title={firstName ? `Здравейте, ${firstName}` : "Моите регистрации"}
        actions={
          <Button asChild>
            <Link to="/register">
              <Plus /> Нова регистрация
            </Link>
          </Button>
        }
      />

      {!isAuthenticated ? (
        <EmptyState
          icon={LogIn}
          title="Влезте в акаунта си"
          description="За да видите своите регистрации, влезте в профила си."
          action={<Button onClick={() => login("/me")}>Вход</Button>}
        />
      ) : regs.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : regs.data.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Няма регистрации"
          description="Когато се запишете за събитие, то ще се появи тук."
          action={
            <Button asChild>
              <Link to="/register">Нова регистрация</Link>
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {regs.data.map(({ event, registration }) => (
            <Link
              key={registration.id}
              to="/me/$eventId"
              params={{ eventId: event.id }}
              className="flex items-center gap-4 rounded-xl border bg-card p-5 transition-colors hover:border-ring/50"
            >
              <div className="min-w-0 flex-1">
                <div className="text-lg font-bold">{event.name}</div>
                <div className="mt-1 text-sm text-muted-foreground">
                  {registration.code}
                </div>
              </div>
              <Badge variant={registrationStatusBadgeVariant(registration.status)}>
                {REGISTRATION_STATUS_LABELS[registration.status]}
              </Badge>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
            </Link>
          ))}
        </div>
      )}
    </RegistrationLayout>
  );
}
