import { LogIn } from "lucide-react";
import { useEvents } from "@/application/events";
import { useMyProfile } from "@/application/me";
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

export function DashboardPage() {
  const { isAuthenticated, login, register } = useAuth();
  const profile = useMyProfile(isAuthenticated);
  const regs = useMyRegistrations(isAuthenticated);
  const events = useEvents();
  const firstName = profile.data?.givenName || profile.data?.name || "";

  if (!isAuthenticated) {
    return (
      <RegistrationLayout>
        <EmptyState
          icon={LogIn}
          title="Влезте в акаунта си или се регистрирайте"
          description="За да видите своите регистрации, влезте в профила си."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Button onClick={() => login("/me")}>Вход</Button>
              <Button variant="outline" onClick={() => register("/me")}>
                Регистрирай се
              </Button>
            </div>
          }
        />
      </RegistrationLayout>
    );
  }

  if (regs.isLoading) {
    return (
      <RegistrationLayout>
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </RegistrationLayout>
    );
  }

  const items: DashboardRegItem[] = regs.data.map(({ event, registration }) => ({
    eventId: event.id,
    eventName: event.name,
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
      e.status === "open" &&
      new Date(e.registrationOpensAt!).getTime() <= Date.now() &&
      Date.now() <= new Date(e.registrationClosesAt!).getTime() &&
      !registeredIds.has(e.id)
  );

  return (
    <RegistrationLayout>
      <DashboardView
        name={firstName}
        registrations={items}
        openEvents={openEvents}
      />
    </RegistrationLayout>
  );
}
