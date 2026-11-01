import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  ArrowLeft,
  ChevronsUpDown,
  LayoutDashboard,
  LogIn,
  LogOut,
} from "lucide-react";
import { useMyProfile } from "@/application/me";
import { useHealth } from "@/application/system";
import { formatSofiaDateTime } from "@/lib/datetime";
import { useAuth } from "../hooks/useAuth";
import { useModuleLinks } from "../hooks/useModuleLinks";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Separator } from "./ui/separator";
import { Button } from "./ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "./ui/sidebar";
import { useSidebar } from "./ui/sidebar-context";

/**
 * The one sidebar shell the sidebar-based modules use (admin console,
 * scoring), so they share a single header, collapse behaviour and
 * account menu. The brand lives only on ModuleShell's rail; the sidebar
 * header just names the module.
 *
 * Collapse is offcanvas, not icon: beside the rail, an icon-collapsed sidebar
 * would be a second strip of icons.
 */
export function ModuleSidebarShell({
  title,
  subtitle,
  nav,
  children,
}: {
  title: string;
  /** Under the title in the sidebar header — e.g. the event switcher. */
  subtitle?: ReactNode;
  /** SidebarGroup(s) with the module's navigation. */
  nav: ReactNode;
  /** Everything right of the sidebar, below the top bar. */
  children: ReactNode;
}) {
  const { isAuthenticated, logout } = useAuth();

  return (
    <SidebarProvider>
      <CloseMobileOnNavigate />
      {/* Shifted past ModuleShell's rail (0 when the rail is hidden). */}
      <Sidebar
        collapsible="offcanvas"
        className="md:left-(--rail-width) group-data-[collapsible=offcanvas]:md:left-[calc(var(--sidebar-width)*-1)]"
      >
        <SidebarHeader className="px-4 py-3">
          <span className="truncate font-semibold">{title}</span>
          {subtitle}
        </SidebarHeader>
        <SidebarContent>
          <MobileModules />
          {nav}
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <UserMenu />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset>
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 h-4" />
          <span className="truncate text-sm font-semibold">{title}</span>
          {isAuthenticated ? (
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <Button asChild variant="ghost" size="sm" className="px-2 sm:px-3">
                <Link to="/" aria-label="Към таблото" title="Към таблото">
                  <LayoutDashboard className="size-4" />
                  <span className="hidden sm:inline">Към таблото</span>
                </Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => logout()}
                aria-label="Изход"
              >
                <LogOut className="size-4" />
                <span className="hidden sm:inline">Изход</span>
              </Button>
            </div>
          ) : null}
        </header>
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}

/**
 * On phones the module rail is hidden, so the other modules sit at the top of
 * the drawer menu instead. Nothing for someone with a single module.
 */
function MobileModules() {
  const links = useModuleLinks();
  if (links.length < 2) return null;

  return (
    <SidebarGroup className="md:hidden">
      <SidebarGroupLabel>Модули</SidebarGroupLabel>
      <SidebarMenu>
        {links
          .filter((link) => !link.active)
          .map(({ module, to }) => {
            const Icon = module.icon;
            return (
              <SidebarMenuItem key={module.id}>
                <SidebarMenuButton asChild>
                  <Link to={to}>
                    <Icon className="size-4" />
                    <span>{module.shortLabel}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
      </SidebarMenu>
    </SidebarGroup>
  );
}

/**
 * The mobile sheet doesn't close itself when a link inside it navigates, and
 * left open it covers the screen the user just picked. Watching the location
 * covers every link without wiring each one.
 */
function CloseMobileOnNavigate() {
  const { openMobile, setOpenMobile } = useSidebar();
  const href = useRouterState({ select: (s) => s.location.href });
  const [seen, setSeen] = useState(href);
  if (href !== seen) {
    setSeen(href);
    if (openMobile) setOpenMobile(false);
  }
  return null;
}

/** Sidebar-footer account control: profile + sign out, or a sign-in button. */
function UserMenu() {
  const { isAuthenticated, login, logout } = useAuth();
  const profile = useMyProfile(isAuthenticated);

  if (!isAuthenticated) {
    return (
      <SidebarMenuButton onClick={() => login(window.location.pathname)}>
        <LogIn />
        <span>Вход</span>
      </SidebarMenuButton>
    );
  }

  const p = profile.data;
  const name =
    [p?.givenName, p?.familyName].filter(Boolean).join(" ") ||
    p?.name ||
    p?.username ||
    "Организатор";
  const initials = name.charAt(0).toUpperCase() || "?";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton
          size="lg"
          className="data-[state=open]:bg-sidebar-accent"
          data-ph-mask
        >
          <Avatar className="size-8 rounded-lg">
            {p?.avatar ? <AvatarImage src={p.avatar} alt={name} /> : null}
            <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
          </Avatar>
          <div className="grid flex-1 text-left leading-tight">
            <span className="truncate font-medium">{name}</span>
            {p?.email ? (
              <span className="truncate text-xs text-muted-foreground">
                {p.email}
              </span>
            ) : null}
          </div>
          <ChevronsUpDown className="ml-auto size-4" />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        <DropdownMenuLabel className="font-normal" data-ph-mask>
          <div className="grid leading-tight">
            <span className="truncate font-medium">{name}</span>
            {p?.email ? (
              <span className="truncate text-xs text-muted-foreground">
                {p.email}
              </span>
            ) : null}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/">
            <ArrowLeft /> Към таблото
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => logout()}>
          <LogOut /> Изход
        </DropdownMenuItem>
        <BuildInfo />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The running API's build (`GET /health`) in small print at the foot of the
 * profile menu: short commit SHA, source branch/tag and build time (Sofia).
 * Renders nothing until the health check answers.
 */
function BuildInfo() {
  const health = useHealth();
  if (!health.data) return null;
  const { commit, source, compiledAt } = health.data;
  const builtAt = Number.isNaN(Date.parse(compiledAt))
    ? compiledAt
    : formatSofiaDateTime(compiledAt);

  return (
    <>
      <DropdownMenuSeparator />
      <div
        className="px-2 py-1 text-[11px] leading-snug text-muted-foreground"
        title={commit}
      >
        <div>
          Версия <span className="font-mono">{commit.slice(0, 7)}</span> ·{" "}
          {source}
        </div>
        <div>Билд {builtAt}</div>
      </div>
    </>
  );
}
