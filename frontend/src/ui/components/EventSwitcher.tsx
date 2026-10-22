import { useNavigate, useParams, useRouterState } from "@tanstack/react-router";
import { CalendarDays, Check, ChevronsUpDown } from "lucide-react";
import { useSelectedEvent } from "@/application/selectedEvent";
import { EVENT_STATUS_LABELS } from "@/core/entities";
import {
  getBackofficeModule,
  type BackofficeModuleId,
} from "@/ui/lib/backofficeModules";
import { swapEventSlug } from "@/ui/lib/selectedEvent";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

/**
 * The shared event picker, at the top of an event-bound module's side menu.
 * Choosing an event makes it the Selected event for every module and reopens
 * the current page under the new slug.
 */
export function EventSwitcher({ moduleId }: { moduleId: BackofficeModuleId }) {
  const { slug, event, events, isLoading, select } = useSelectedEvent();
  const { eventSlug } = useParams({ strict: false }) as { eventSlug?: string };
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const module = getBackofficeModule(moduleId);

  // The route is the truth while one is open; the remembered choice otherwise.
  const shown = events.find((e) => e.slug === (eventSlug ?? slug)) ?? event;

  const choose = (next: string) => {
    select(next);
    const samePage = eventSlug ? swapEventSlug(pathname, eventSlug, next) : null;
    void navigate({ to: samePage ?? module.entry(next) });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={isLoading}
        className="flex w-full items-center gap-2 rounded-md border bg-background px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        aria-label="Избор на събитие"
      >
        <CalendarDays className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate">
          {shown?.shortName ?? "Изберете събитие"}
        </span>
        <ChevronsUpDown className="size-4 shrink-0 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {events.length === 0 ? (
          <div className="px-2 py-1.5 text-sm text-muted-foreground">
            Няма достъпни събития.
          </div>
        ) : (
          events.map((e) => (
            <DropdownMenuItem key={e.id} onSelect={() => choose(e.slug)}>
              <Check
                className={`size-4 ${e.slug === shown?.slug ? "" : "invisible"}`}
              />
              <span className="min-w-0 flex-1 truncate">{e.shortName}</span>
              <span className="text-xs text-muted-foreground">
                {EVENT_STATUS_LABELS[e.status]}
              </span>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
