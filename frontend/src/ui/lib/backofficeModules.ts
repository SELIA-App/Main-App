import {
  BedDouble,
  BookOpen,
  Bus,
  CalendarClock,
  Gavel,
  Settings2,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import type { Principal } from "@/core/entities";
import {
  canAccessEvents,
  canAccessSchedule,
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
  id:
    | "events"
    | "system"
    | "accommodation"
    | "logistics"
    | "scoring"
    | "schedule"
    | "guide";
  label: string;
  /** The rail label and the drawer entry. */
  shortLabel: string;
  description: string;
  icon: LucideIcon;
  /** The module's colour: a `data-accent` value from `index.css`. */
  accent: "blue" | "purple" | "green" | "amber" | "teal" | "rose" | "graphite";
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

export const BACKOFFICE_MODULES: readonly BackofficeModule[] = [
  {
    id: "events",
    label: "Събития",
    shortLabel: "Събития",
    description: "Настройка на събитието, участници, статистика и експорт.",
    icon: Trophy,
    accent: "blue",
    eventBound: true,
    canAccess: canAccessEvents,
    entry: (eventSlug) => (eventSlug ? `/events/${eventSlug}` : "/events"),
    matches: under("/events"),
  },
  {
    id: "accommodation",
    label: "Настаняване",
    shortLabel: "Настаняване",
    description: "Хотели, групи, стаи и регистратура.",
    icon: BedDouble,
    accent: "purple",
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
    accent: "green",
    eventBound: true,
    canAccess: canManageBoarding,
    entry: (eventSlug) =>
      eventSlug ? `/logistics/${eventSlug}` : "/logistics",
    matches: under("/logistics"),
  },
  {
    id: "scoring",
    label: "Оценяване",
    shortLabel: "Оценяване",
    description:
      "Оценяване, класиране, предадени работи, групи, сертификати и настройка на оценяването.",
    icon: Gavel,
    accent: "amber",
    eventBound: true,
    canAccess: canAccessScoring,
    entry: (eventSlug) => (eventSlug ? `/scoring/${eventSlug}/table` : "/scoring"),
    matches: under("/scoring"),
  },
  {
    id: "schedule",
    label: "Програма",
    shortLabel: "Програма",
    description: "Програма на събитието по дни: записи, места и видимост.",
    icon: CalendarClock,
    accent: "rose",
    eventBound: true,
    canAccess: canAccessSchedule,
    entry: (eventSlug) => (eventSlug ? `/schedule/${eventSlug}` : "/schedule"),
    matches: under("/schedule"),
  },
  {
    id: "system",
    label: "Система",
    shortLabel: "Система",
    description:
      "Училища, типове събития, хотели, потребители с роли, празни акаунти, служебни декларации, история и известия от Logto.",
    icon: Settings2,
    accent: "teal",
    eventBound: false,
    canAccess: canAdministerSystem,
    entry: () => "/system/schools",
    matches: under("/system"),
  },
  {
    id: "guide",
    label: "Ръководство",
    shortLabel: "Ръководство",
    description:
      "Практически насоки за задачите — кога, как и с какви възможности.",
    icon: BookOpen,
    accent: "graphite",
    eventBound: false,
    canAccess: canAccessSchedule,
    entry: () => "/guide",
    matches: under("/guide"),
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
