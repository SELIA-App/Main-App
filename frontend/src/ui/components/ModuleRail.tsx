import { useEffect } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useRememberRouteEvent } from "@/application/selectedEvent";
import { useAuth } from "../hooks/useAuth";
import { useModuleLinks } from "../hooks/useModuleLinks";
import { useSubdomain } from "../hooks/useSubdomain";
import { cn } from "@/lib/utils";

/**
 * Root shell: a Slack-style far-left rail for switching between modules, with
 * every route rendered to its right. Mounted once at the router root so it
 * stays put across module switches instead of remounting with each layout.
 *
 * Shown to anyone who can open 2+ modules while inside a module — never in
 * `/accommodation`, which keeps its own top bar. On phones it is hidden and
 * the other modules sit in the module's drawer menu, below its pages
 * (ModuleSidebarShell). Its width is published as `--rail-width` so the
 * module's fixed sidebar can sit beside it.
 */
export function ModuleShell() {
  const { isAuthenticated } = useAuth();
  const subdomain = useSubdomain();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const links = useModuleLinks();
  const isBackoffice = isAuthenticated && subdomain === "backoffice";
  useRememberRouteEvent(isBackoffice && links.length > 0);

  const isAccommodation =
    pathname === "/accommodation" || pathname.startsWith("/accommodation/");
  const showRail =
    isBackoffice &&
    links.length > 1 &&
    links.some((link) => link.active) &&
    !isAccommodation;

  // On the root element so portals (dialogs, menus) take the colour too.
  const accent = links.find((link) => link.active)?.module.accent;
  useEffect(() => {
    if (!isBackoffice || !accent) return;
    document.documentElement.dataset.accent = accent;
    return () => {
      delete document.documentElement.dataset.accent;
    };
  }, [isBackoffice, accent]);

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
          {links.map(({ module, to, active }) => {
            const Icon = module.icon;
            return (
              <Link
                key={module.id}
                to={to}
                aria-current={active ? "page" : undefined}
                data-accent={module.accent}
                className="group flex w-full flex-col items-center gap-1 px-1 text-[11px] font-medium text-sidebar-foreground"
              >
                <span
                  className={cn(
                    "flex size-10 items-center justify-center rounded-xl text-primary/70 transition-colors group-hover:bg-sidebar-accent group-hover:text-primary",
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
                  {module.shortLabel}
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
