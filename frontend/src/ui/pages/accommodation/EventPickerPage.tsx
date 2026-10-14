import { useEffect } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEvents } from "@/application/events";
import { useMe } from "@/application/me";
import { BackofficeAccessScreen } from "@/ui/components/BackofficeAccessScreen";
import { canSeeAccommodation } from "@/ui/components/accommodation/scopes";
import { Badge } from "@/ui/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/ui/components/ui/card";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useAuth } from "@/ui/hooks/useAuth";

/**
 * Entry point for the module. Legacy had a single implicit event, so this screen
 * has no legacy counterpart — it exists only because every endpoint here is
 * `/events/:eventId/*`. With exactly one open event it forwards immediately, so
 * the staff-facing flow stays identical to legacy.
 *
 * `EventDto.status` is `"draft" | "open" | "closed"` (no `"archived"`) — the
 * event staff work this console against day-of is the one marked `"open"`.
 */
export function EventPickerPage() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const me = useMe(isAuthenticated);
  const canEnterModule = isAuthenticated && canSeeAccommodation(me.data);
  const events = useEvents(
    canEnterModule && !me.isLoading && !me.isError,
  );
  const navigate = useNavigate();
  const open = (events.data ?? []).filter((e) => e.status === "open");
  const soleOpenEventSlug = open.length === 1 ? open[0].slug : undefined;

  useEffect(() => {
    if (soleOpenEventSlug) {
      navigate({
        to: "/accommodation/$eventSlug",
        params: { eventSlug: soleOpenEventSlug },
        replace: true,
      });
    }
  }, [soleOpenEventSlug, navigate]);

  if (isAuthLoading || (isAuthenticated && me.isLoading)) {
    return <BackofficeAccessScreen state="loading" />;
  }

  if (!isAuthenticated) {
    return (
      <BackofficeAccessScreen
        state="login"
        onLogin={() => login("/accommodation")}
      />
    );
  }

  if (me.isError) {
    return (
      <BackofficeAccessScreen
        state="error"
        error={me.error}
        onRetry={() => void me.refetch()}
        onLogin={() => login("/accommodation")}
        retrying={me.isFetching}
      />
    );
  }

  if (!canEnterModule) {
    return me.data ? (
      <BackofficeAccessScreen
        state="module-denied"
        moduleId="accommodation"
        principal={me.data}
      />
    ) : (
      <BackofficeAccessScreen state="no-access" />
    );
  }

  if (events.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <PageTitle>Изберете събитие</PageTitle>
      <div className="mt-6 space-y-3">
        {open.length === 0 ? (
          <p className="text-sm text-muted-foreground">Няма активни събития.</p>
        ) : (
          open.map((e) => (
            <Card key={e.id}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  <Link
                    to="/accommodation/$eventSlug"
                    params={{ eventSlug: e.slug }}
                    className="hover:text-primary"
                  >
                    {e.name}
                  </Link>
                  {/* The same label the console's top bar shows once inside. */}
                  <Badge variant="secondary" title="Кратко име">
                    {e.shortName}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                {e.status}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
