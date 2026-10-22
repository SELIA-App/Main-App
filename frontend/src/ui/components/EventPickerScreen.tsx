import { useEffect } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useSelectedEvent } from "@/application/selectedEvent";
import {
  EVENT_STATUS_LABELS,
  EVENT_STATUS_STYLES,
} from "@/core/entities";
import {
  getBackofficeModule,
  type BackofficeModuleId,
} from "@/ui/lib/backofficeModules";
import { Badge } from "./ui/badge";
import { Card, CardHeader, CardTitle } from "./ui/card";
import { Skeleton } from "./ui/skeleton";
import { PageTitle } from "./ui/typography";

/**
 * A module's root, `/<module>`: the shared event picker. A remembered event
 * the caller may still open (or the only allowed one) opens straight away;
 * otherwise the allowed events are listed. `forcePick` always lists them —
 * "change the event" from a module that has no picker of its own.
 */
export function EventPickerScreen({
  moduleId,
  forcePick = false,
}: {
  moduleId: BackofficeModuleId;
  forcePick?: boolean;
}) {
  const module = getBackofficeModule(moduleId);
  const { slug, events, isLoading, select } = useSelectedEvent();
  const navigate = useNavigate();
  const target = forcePick
    ? undefined
    : (slug ?? (events.length === 1 ? events[0].slug : undefined));

  useEffect(() => {
    if (!target) return;
    select(target);
    void navigate({ to: module.entry(target), replace: true });
  }, [target, select, navigate, module]);

  if (isLoading || target) return <Skeleton className="h-40 w-full" />;

  return (
    <div className="mx-auto max-w-2xl py-8">
      <PageTitle>Изберете събитие</PageTitle>
      <p className="mt-2 text-sm text-muted-foreground">
        Изборът се помни и важи за всички модули, докато не го смените.
      </p>
      <div className="mt-6 space-y-3">
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Нямате достъп до нито едно събитие.
          </p>
        ) : (
          events.map((e) => (
            <Card key={e.id}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  <Link
                    to={module.entry(e.slug)}
                    onClick={() => select(e.slug)}
                    className="hover:text-primary"
                  >
                    {e.name}
                  </Link>
                  <Badge variant="secondary" title="Кратко име">
                    {e.shortName}
                  </Badge>
                  <Badge className={EVENT_STATUS_STYLES[e.status]}>
                    {EVENT_STATUS_LABELS[e.status]}
                  </Badge>
                </CardTitle>
              </CardHeader>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
