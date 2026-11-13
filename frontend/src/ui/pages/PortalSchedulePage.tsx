import { Link, useLocation, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, Inbox, LogIn, RefreshCw } from "lucide-react";
import { usePortalSchedule } from "@/application/me";
import { RegistrationLayout } from "@/ui/components/RegistrationLayout";
import { Button } from "@/ui/components/ui/button";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useAuth } from "@/ui/hooks/useAuth";
import { PortalScheduleView } from "@/ui/pages/participant/PortalScheduleView";
import { usePortalEvent } from "@/ui/pages/participant/usePortalEvent";

/**
 * `/me/$eventSlug/schedule`: the participant's programme, refreshed every 30 s.
 * `?day=YYYY-MM-DD` picks the day shown; without it, the day nearest today.
 */
export function PortalSchedulePage() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const { day } = useSearch({ from: "/me/$eventSlug/schedule" });
  const navigate = useNavigate();
  const { href } = useLocation();
  const { event } = usePortalEvent(isAuthenticated);
  const eventId = event.data?.id ?? "";
  const schedule = usePortalSchedule(eventId, {
    enabled: isAuthenticated && eventId !== "",
    live: true,
  });

  if (isAuthLoading || (isAuthenticated && (event.isLoading || schedule.isLoading))) {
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
          action={<Button onClick={() => login(href)}>Вход</Button>}
        />
      </RegistrationLayout>
    );
  }

  if (event.isError || schedule.isError) {
    return (
      <RegistrationLayout photoBackground recitalTheme>
        <EmptyState
          icon={RefreshCw}
          title="Не успяхме да заредим програмата"
          description="Данните не са налични в момента. Опитайте отново."
          action={
            <Button onClick={() => void (event.isError ? event.refetch() : schedule.refetch())}>
              Опитай отново
            </Button>
          }
        />
      </RegistrationLayout>
    );
  }

  if (!event.data) {
    return (
      <RegistrationLayout photoBackground recitalTheme>
        <EmptyState
          icon={Inbox}
          title="Събитието не е намерено"
          description="Няма събитие на този адрес."
          action={
            <Button asChild>
              <Link to="/me">Към таблото</Link>
            </Button>
          }
        />
      </RegistrationLayout>
    );
  }

  // Null until the Schedule is announced: the same page, saying „предстои“.
  return (
    <RegistrationLayout photoBackground recitalTheme>
      <PortalScheduleView
        eventName={event.data.name}
        schedule={schedule.data ?? { tabs: [] }}
        day={day}
        onDayChange={(date) =>
          void navigate({
            to: "/me/$eventSlug/schedule",
            params: { eventSlug: event.data!.slug },
            search: { day: date },
          })
        }
        back={
          <Link
            to="/me/$eventSlug"
            params={{ eventSlug: event.data.slug }}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> Обратно към регистрацията
          </Link>
        }
      />
    </RegistrationLayout>
  );
}
