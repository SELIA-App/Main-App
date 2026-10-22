import { useParams, useRouterState } from "@tanstack/react-router";
import { useMe } from "@/application/me";
import { useSelectedEvent } from "@/application/selectedEvent";
import {
  getAccessibleBackofficeModules,
  type BackofficeModule,
} from "@/ui/lib/backofficeModules";
import { useAuth } from "./useAuth";

/**
 * The modules the caller can open, each with the link that opens it: an
 * event-bound module keeps the slug of the event being worked on (the open
 * route's, else the remembered one), so switching module keeps the event.
 */
export function useModuleLinks(): {
  module: BackofficeModule;
  to: string;
  active: boolean;
}[] {
  const { isAuthenticated } = useAuth();
  const me = useMe(isAuthenticated);
  const modules = getAccessibleBackofficeModules(me.data);
  const selected = useSelectedEvent(isAuthenticated && modules.length > 1);
  const { eventSlug } = useParams({ strict: false }) as { eventSlug?: string };
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const slug = eventSlug ?? selected.slug;

  return modules.map((module) => ({
    module,
    to: module.entry(module.eventBound ? slug : undefined),
    active: module.matches(pathname),
  }));
}
