import { Link } from "@tanstack/react-router";
import { useCategories } from "@/application/events";
import { Badge } from "@/ui/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/ui/components/ui/card";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

/**
 * Read-only summary of how each category in this event is scored. The criteria
 * themselves are edited on the category under Defaults → Catalog.
 */
export function EventScoringPage() {
  const { eventId } = useScopedEvent();
  const categories = useCategories(eventId || undefined);
  const scored = (categories.data ?? []).filter((c) => c.scoreTemplate);

  if (categories.isLoading) return <Skeleton className="h-40 w-full" />;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Scoring criteria are configured per category under{" "}
        <Link to="/admin/catalog" className="text-primary hover:underline">
          Defaults
        </Link>
        .
      </p>

      {scored.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No categories in this event are scored yet.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {scored.map((c) => (
            <Card key={c.id}>
              <CardHeader>
                <CardTitle className="text-base">{c.name}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="divide-y text-sm">
                  {c.scoreTemplate!.criteria.map((crit, i) => (
                    <li key={i} className="flex items-center justify-between py-2">
                      <span className="flex items-center gap-2">
                        {crit.label}
                        <Badge
                          className={
                            crit.computed
                              ? "bg-brand-blue"
                              : "bg-secondary text-secondary-foreground"
                          }
                        >
                          {crit.computed ? "auto" : "jury"}
                        </Badge>
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {crit.minScore != null ? `${crit.minScore}–` : ""}
                        {crit.maxPoints} pts
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
