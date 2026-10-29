import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft, CalendarX, LogIn, RefreshCw } from "lucide-react";
import { usePortalSchedule } from "@/application/me";
import { useEvents } from "@/application/events";
import { RegistrationLayout } from "@/ui/components/RegistrationLayout";
import { Button } from "@/ui/components/ui/button";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useAuth } from "@/ui/hooks/useAuth";
import { PortalScheduleView } from "@/ui/pages/participant/PortalScheduleView";

/** `/me/$eventId/schedule`: the participant's programme, refreshed every 30 s. */
export function PortalSchedulePage() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const params = useParams({ strict: false }) as { eventId?: string };
  const eventId = params.eventId ?? "";
  const events = useEvents(isAuthenticated);
  const schedule = usePortalSchedule(eventId, {
    enabled: isAuthenticated,
    live: true,
  });
  const eventName = (events.data ?? []).find((e) => e.id === eventId)?.name ?? "Събитие";

  if (isAuthLoading || (isAuthenticated && schedule.isLoading)) {
    return (
      <RegistrationLayout photoBackground recitalTheme>
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      </RegistrationLayout>
    );
  }

  if (!isAuthenticated) {
    return (
      <RegistrationLayout photoBackground recitalTheme>
        <EmptyState
          icon={LogIn}
          title="Влезте в акаунта си"
          description="Влезте, за да видите програмата."
          action={<Button onClick={() => login(`/me/${eventId}/schedule`)}>Вход</Button>}
        />
      </RegistrationLayout>
    );
  }

  if (schedule.isError) {
    return (
      <RegistrationLayout photoBackground recitalTheme>
        <EmptyState
          icon={RefreshCw}
          title="Не успяхме да заредим програмата"
          description="Данните не са налични в момента. Опитайте отново."
          action={<Button onClick={() => void schedule.refetch()}>Опитай отново</Button>}
        />
      </RegistrationLayout>
    );
  }

  if (!schedule.data) {
    return (
      <RegistrationLayout photoBackground recitalTheme>
        <EmptyState
          icon={CalendarX}
          title="Програмата още не е обявена"
          description="Ще я видите тук, когато организаторите я публикуват."
          action={
            <Button asChild>
              <Link to="/me">Към таблото</Link>
            </Button>
          }
        />
      </RegistrationLayout>
    );
  }

  return (
    <RegistrationLayout photoBackground recitalTheme>
      <PortalScheduleView
        eventName={eventName}
        schedule={schedule.data}
        back={
          <Link
            to="/me/$eventId"
            params={{ eventId }}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> Обратно към регистрацията
          </Link>
        }
      />
    </RegistrationLayout>
  );
}
