import type { ComponentType } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { BedDouble, Gavel, LayoutDashboard } from "lucide-react";
import type { Principal } from "@/core/entities";
import {
  canAccessScoring,
  isAdmin,
  isOrganizer,
  useMe,
} from "@/application/me";
import { useAuth } from "../hooks/useAuth";
import { canSeeAccommodation } from "./accommodation/scopes";
import { useSubdomain } from "../hooks/useSubdomain";
import { cn } from "@/lib/utils";

const MODULES: {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  visible: (p: Principal | undefined) => boolean;
}[] = [
  { to: "/admin", label: "Админ", icon: LayoutDashboard, visible: isAdmin },
  {
    to: "/accommodation",
    label: "Логистика",
    icon: BedDouble,
    visible: canSeeAccommodation,
  },
  {
    to: "/scoring",
    label: "Оценяване",
    icon: Gavel,
    visible: canAccessScoring,
  },
];

/**
 * Root shell: a Slack-style far-left rail for switching between modules, with
 * every route rendered to its right. Mounted once at the router root so it
 * stays put across module switches instead of remounting with each layout.
 *
 * Organizers only — desk staff, judges and participants keep a single-module
 * app with nothing to switch between. Its width is published as
 * `--rail-width` so AdminLayout's fixed sidebar can sit beside it.
 */
export function ModuleShell() {
  const { isAuthenticated } = useAuth();
  const me = useMe(isAuthenticated);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const subdomain = useSubdomain();

  const isAccommodation =
    pathname === "/accommodation" || pathname.startsWith("/accommodation/");
  const showRail =
    isAuthenticated &&
    isOrganizer(me.data) &&
    subdomain === "backoffice" &&
    !isAccommodation;
  const modules = showRail ? MODULES.filter((m) => m.visible(me.data)) : [];

  // ponytail: rail hidden below md — each module already has its own mobile
  // nav; add module links to those drawers if phones need switching.
  return (
    <div
      className={cn(
        "flex min-h-svh",
        showRail ? "md:[--rail-width:4.5rem]" : "[--rail-width:0px]",
      )}
    >
      {showRail ? (
        <nav
          aria-label="Модули"
          className="sticky top-0 z-20 hidden h-svh w-(--rail-width) shrink-0 flex-col items-center gap-3 border-r border-sidebar-border bg-sidebar py-3 md:flex"
        >
          <Link
            to="/"
            className="mb-2 flex size-10 items-center justify-center rounded-xl"
            aria-label="Начало"
            title="Начало"
          >
            <img
              src="/logo-selia.png"
              alt=""
              aria-hidden="true"
              className="size-10 object-contain"
            />
          </Link>
          {modules.map(({ to, label, icon: Icon }) => {
            const active = pathname === to || pathname.startsWith(`${to}/`);
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? "page" : undefined}
                className="group flex w-full flex-col items-center gap-1 px-1 text-[11px] font-medium text-sidebar-foreground"
              >
                <span
                  className={cn(
                    "flex size-10 items-center justify-center rounded-xl transition-colors group-hover:bg-sidebar-accent",
                    active &&
                      "bg-sidebar-accent text-primary ring-1 ring-sidebar-border",
                  )}
                >
                  <Icon className="size-5" />
                </span>
                <span
                  className={cn(
                    "max-w-full truncate",
                    active && "text-primary",
                  )}
                >
                  {label}
                </span>
              </Link>
            );
          })}
        </nav>
      ) : null}
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}
