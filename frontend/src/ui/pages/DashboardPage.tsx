import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { LogIn, RefreshCw } from "lucide-react";
import { useActiveScheduleEventId } from "@/application/me";
import { takePortalScheduleRedirect } from "@/ui/pages/participant/portal-schedule";
import { useEvents } from "@/application/events";
import { useMyRegistrations } from "@/application/registrations";
import { PARTICIPATION_ROLE_LABELS } from "@/core/entities";
import { RegistrationLayout } from "@/ui/components/RegistrationLayout";
import { Button } from "@/ui/components/ui/button";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  DashboardView,
  type DashboardRegItem,
} from "@/ui/pages/participant/DashboardView";
import { useAuth } from "@/ui/hooks/useAuth";
import { useCurrentTime } from "@/ui/hooks/useCurrentTime";
import { isRegistrationOpen } from "@/ui/pages/participant/dashboard-data";
import { RegistrationHelpVideos } from "@/ui/pages/participant/RegistrationHelpVideos";

export function DashboardPage() {
  const { isAuthenticated, isLoading: isAuthLoading, login, register } = useAuth();
  const regs = useMyRegistrations(isAuthenticated);
  const events = useEvents(isAuthenticated);
  const now = useCurrentTime();
  const activeScheduleEventId = useActiveScheduleEventId(isAuthenticated);
  const navigate = useNavigate();

  // During a contest, opening the Portal lands on its programme, once per session.
  const redirectTo = activeScheduleEventId.data ?? null;
  useEffect(() => {
    if (!redirectTo) return;
    let storage: Storage | null = null;
    try {
      storage = window.sessionStorage;
    } catch {
      storage = null;
    }
    if (takePortalScheduleRedirect(storage)) {
      void navigate({ to: "/me/$eventId/schedule", params: { eventId: redirectTo }, replace: true });
    }
  }, [redirectTo, navigate]);

  if (isAuthLoading || (isAuthenticated && regs.isLoading)) {
    return (
      <RegistrationLayout dashboardTheme>
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </RegistrationLayout>
    );
  }

  if (!isAuthenticated) {
    return (
      <RegistrationLayout dashboardTheme>
        <div className="dashboard-sign-in-wrap">
          <EmptyState
            className="dashboard-sign-in"
            icon={LogIn}
            title="Влезте в акаунта си или се регистрирайте"
            description="За да видите състезанията, влезте в акаунта си."
            action={
              <div className="flex flex-wrap justify-center gap-3">
                <Button onClick={() => login("/me")}>Вход</Button>
                <Button
                  className="bg-brand-red text-white hover:bg-brand-red/90"
                  onClick={() => register("/me")}
                >
                  Регистрирай се
                </Button>
              </div>
            }
          />
          <RegistrationHelpVideos />
        </div>
      </RegistrationLayout>
    );
  }

  if (regs.isError) {
    return (
      <RegistrationLayout dashboardTheme>
        <EmptyState
          icon={RefreshCw}
          title="Не успяхме да заредим таблото"
          description="Регистрациите и събитията не са налични в момента. Опитайте отново."
          action={
            <Button onClick={() => void Promise.all([events.refetch(), regs.refetch()])}>
              Опитай отново
            </Button>
          }
        />
      </RegistrationLayout>
    );
  }

  const items: DashboardRegItem[] = regs.data.map(({ event, registration }) => ({
    eventId: event.id,
    eventName: event.name,
    eventStartsAt: event.startsAt,
    eventEndsAt: event.endsAt,
    code: registration.code,
    status: registration.status,
    attended: registration.attended,
    categoryLabel: null,
    roleLabel: PARTICIPATION_ROLE_LABELS[registration.participationRole],
  }));

  // Open events the user is not already registered for.
  const registeredIds = new Set(items.map((i) => i.eventId));
  const openEvents = (events.data ?? []).filter(
    (e) => 
      isRegistrationOpen(e, now) &&
      !registeredIds.has(e.id)
  );

  return (
    <RegistrationLayout dashboardTheme>
      <DashboardView
        now={now}
        registrations={items}
        openEvents={openEvents}
      />
    </RegistrationLayout>
  );
}
