import {
  BedDouble,
  Bus,
  Gavel,
  Settings2,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import type { Principal } from "@/core/entities";
import {
  canAccessEvents,
  canAccessScoring,
  canAdministerSystem,
} from "@/application/me";
import {
  canManageArrivals,
  canManageBoarding,
  canManageRooms,
} from "@/ui/components/accommodation/scopes";

/** Any `accommodation:*` permission (admin, rooms, arrivals). */
const canUseAccommodationDesks = (p: Principal | undefined): boolean =>
  canManageRooms(p) || canManageArrivals(p);

export type BackofficeModule = {
  id: "events" | "system" | "accommodation" | "logistics" | "scoring";
  label: string;
  /** The rail label and the drawer entry. */
  shortLabel: string;
  description: string;
  icon: LucideIcon;
  /** Event-bound modules live under `/<module>/:eventSlug/…`. */
  eventBound: boolean;
  /** Holds any permission in the module (the dashboard card, the rail). */
  canAccess: (principal: Principal | undefined) => boolean;
  /**
   * Where the module opens. The one place to repoint when a module's pages
   * move; an event-bound module is given the Selected event's slug when there
   * is one and shows the shared picker otherwise.
   */
  entry: (eventSlug?: string) => string;
  /** Whether a path belongs to the module (the rail's active mark). */
  matches: (pathname: string) => boolean;
};

const under = (prefix: string) => (pathname: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

const SYSTEM_PAGES = ["catalog", "empty-accounts", "schools", "hotels"];

// ponytail: Events and System still share the /admin screens, and Logistics
// the accommodation bus pages, until their own build tasks move the pages;
// only `entry`/`matches` change then.
export const BACKOFFICE_MODULES: readonly BackofficeModule[] = [
  {
    id: "events",
    label: "Събития",
    shortLabel: "Събития",
    description: "Настройка на събитието, участници, статистика и експорт.",
    icon: Trophy,
    eventBound: true,
    canAccess: canAccessEvents,
    entry: (eventSlug) =>
      eventSlug ? `/admin/events/${eventSlug}` : "/admin",
    matches: (pathname) =>
      pathname === "/admin" || pathname.startsWith("/admin/events"),
  },
  {
    id: "accommodation",
    label: "Настаняване",
    shortLabel: "Настаняване",
    description: "Хотели, групи, стаи и регистратура.",
    icon: BedDouble,
    eventBound: true,
    canAccess: canUseAccommodationDesks,
    entry: (eventSlug) =>
      eventSlug ? `/accommodation/${eventSlug}` : "/accommodation",
    matches: under("/accommodation"),
  },
  {
    id: "logistics",
    label: "Логистика",
    shortLabel: "Логистика",
    description: "Автобуси, качване и кой е в автобуса.",
    icon: Bus,
    eventBound: true,
    canAccess: canManageBoarding,
    entry: (eventSlug) => (eventSlug ? `/logistics/${eventSlug}` : "/logistics"),
    matches: under("/logistics"),
  },
  {
    id: "scoring",
    label: "Оценяване",
    shortLabel: "Оценяване",
    description: "Табло, предадени работи и оценяване на участниците.",
    icon: Gavel,
    eventBound: true,
    canAccess: canAccessScoring,
    entry: (eventSlug) => (eventSlug ? `/scoring/${eventSlug}` : "/scoring"),
    matches: under("/scoring"),
  },
  {
    id: "system",
    label: "Система",
    shortLabel: "Система",
    description: "Училища, типове събития, хотели и празни акаунти.",
    icon: Settings2,
    eventBound: false,
    canAccess: canAdministerSystem,
    entry: () => "/admin/schools",
    matches: (pathname) =>
      SYSTEM_PAGES.some((page) => under(`/admin/${page}`)(pathname)),
  },
];

export type BackofficeModuleId = BackofficeModule["id"];

export function getAccessibleBackofficeModules(
  principal: Principal | undefined,
) {
  return BACKOFFICE_MODULES.filter((module) => module.canAccess(principal));
}

export function hasBackofficeAccess(principal: Principal | undefined): boolean {
  return getAccessibleBackofficeModules(principal).length > 0;
}

export function getBackofficeModule(id: BackofficeModuleId): BackofficeModule {
  return BACKOFFICE_MODULES.find((module) => module.id === id)!;
}

export function findBackofficeModule(
  pathname: string,
): BackofficeModule | undefined {
  return BACKOFFICE_MODULES.find((module) => module.matches(pathname));
}
