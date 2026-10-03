import { useEffect } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { LogIn } from "lucide-react";
import { useEvents } from "@/application/events";
import { Button } from "@/ui/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/ui/components/ui/card";
import { EmptyState } from "@/ui/components/ui/empty-state";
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
  const { isAuthenticated, login } = useAuth();
  const events = useEvents(isAuthenticated);
  const navigate = useNavigate();
  const open = (events.data ?? []).filter((e) => e.status === "open");

  useEffect(() => {
    if (open.length === 1) {
      navigate({
        to: "/accommodation/$eventSlug",
        params: { eventSlug: open[0].slug },
        replace: true,
      });
    }
  }, [open, navigate]);

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <EmptyState
          icon={LogIn}
          title="Влезте в акаунта си"
          description="За да достъпите оперативната конзола за настаняване и логистика, влезте в акаунта си."
          action={<Button onClick={() => login("/accommodation")}>Вход</Button>}
        />
      </div>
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
                <CardTitle>
                  <Link
                    to="/accommodation/$eventSlug"
                    params={{ eventSlug: e.slug }}
                    className="hover:text-primary"
                  >
                    {e.name}
                  </Link>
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
