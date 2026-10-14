import { useState, type ReactNode } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { ArrowLeftRight, ChevronDown, LayoutDashboard, LogOut, Menu } from "lucide-react";
import { useMe, useMyProfile } from "@/application/me";
import { useEventHotels } from "@/application/accommodation";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type { Principal } from "@/core/entities";
import { BackofficeAccessScreen } from "@/ui/components/BackofficeAccessScreen";
import { useAuth } from "@/ui/hooks/useAuth";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/ui/components/ui/sheet";
import { Logo } from "@/ui/components/Logo";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  canManageAccommodation,
  canManageArrivals,
  canManageBoarding,
  canManageRooms,
  canSeeAccommodation,
} from "./scopes";
import { NO_HOTEL } from "@/ui/lib/filtering";

interface NavTarget {
  label: string;
  to: string;
  params: Record<string, string>;
  search?: Record<string, string>;
}

/**
 * One entry in the operational nav — either a direct link or a labelled group
 * of them (the hotel lists, the two bus screens). Rendered as a dropdown on
 * wide screens and as an inline section inside the drawer, where a nested
 * popover would be a worse target than simply showing the items.
 */
type NavEntry =
  | ({ kind: "link"; exact?: boolean } & NavTarget)
  | { kind: "group"; label: string; items: NavTarget[] };

/**
 * Slide-out nav for screens below `lg`.
 *
 * Closes on navigation by watching the router's own location rather than
 * wiring `onClick` onto every link: the drawer contains a variable number of
 * hotel entries, and one missed handler leaves the sheet covering the screen
 * the user just asked for.
 */
function MobileNav({
  entries,
  eventName,
  userName,
  onSignOut,
}: {
  entries: NavEntry[];
  eventName: string | null;
  userName: string;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (state) => state.location.href });
  const [seen, setSeen] = useState(pathname);
  if (pathname !== seen) {
    setSeen(pathname);
    if (open) setOpen(false);
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          // `size-11` overrides the icon button's default 36px: this is the
          // only way into the nav on a phone, and 44px is the smallest
          // reliably tappable target.
          className="size-11 lg:hidden"
          aria-label="Отвори менюто"
        >
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[19rem] overflow-y-auto p-0">
        <SheetHeader className="border-b border-border">
          <SheetTitle>Меню</SheetTitle>
          {eventName ? (
            <Link
              to="/accommodation"
              // Tappable, so it carries the same 44px floor as the nav rows
              // below it — a 20px link is a target you miss.
              className="-mx-2 flex min-h-11 items-center rounded-md px-2 text-sm text-muted-foreground hover:text-foreground"
            >
              {eventName} · смени събитие
            </Link>
          ) : null}
        </SheetHeader>

        <nav className="flex flex-col gap-1 p-3">
          {entries.map((entry) =>
            entry.kind === "link" ? (
              <MobileNavLink
                key={entry.label}
                to={entry.to}
                params={entry.params}
                exact={entry.exact}
              >
                {entry.label}
              </MobileNavLink>
            ) : (
              <div key={entry.label} className="mt-2">
                <p className="px-3 py-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {entry.label}
                </p>
                {entry.items.map((item) => (
                  <MobileNavLink
                    key={`${item.label}-${JSON.stringify(item.search ?? {})}`}
                    to={item.to}
                    params={item.params}
                    search={item.search}
                  >
                    {item.label}
                  </MobileNavLink>
                ))}
              </div>
            ),
          )}
        </nav>

        <div className="mt-auto border-t border-border p-3">
          {userName ? (
            <p className="px-3 pb-2 text-sm text-muted-foreground">{userName}</p>
          ) : null}
          <Button
            asChild
            type="button"
            variant="ghost"
            className="min-h-11 w-full justify-start"
          >
            <Link to="/">
              <LayoutDashboard /> Към таблото
            </Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 w-full justify-start"
            onClick={onSignOut}
          >
            <LogOut /> Изход
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Drawer nav row. `min-h-11` is the point of it: 44px is the smallest target
 * that is reliably tappable, and the desktop `NavLink`'s padding alone leaves
 * these rows well under that.
 */
function MobileNavLink({
  to,
  params,
  search,
  exact,
  children,
}: {
  to: string;
  params: Record<string, string>;
  search?: Record<string, string>;
  exact?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      params={params}
      search={search}
      activeOptions={{ exact: Boolean(exact) }}
      className="flex min-h-11 items-center rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      activeProps={{
        className:
          "flex min-h-11 items-center rounded-md px-3 py-2 text-sm font-medium bg-muted text-primary",
      }}
    >
      {children}
    </Link>
  );
}

/**
 * Shell for the operational console.
 *
 * Reproduces the legacy top-nav IA (Начало · Участници ▾ · Хотели и групи ·
 * Настаняване ▾ · Автобуси ▾ · Регистратура · Всички данни · Статистики) so
 * existing staff navigate exactly as they do today. Kept separate from the
 * sidebar AdminLayout on purpose — this is its own module.
 *
 * Every item is scope-gated: an affordance the principal cannot use is not
 * rendered, because a 403 here would be a bug in the UI, not a server decision.
 *
 * The whole nav + `Outlet` is additionally gated behind `authorized`
 * (authenticated AND holding at least one operational scope, `canSeeAccommodation`)
 * — mirrors `AdminLayout`'s `authorized = isAuthenticated && isAdmin(me.data)`
 * pattern. Without this, `GET /events` (public) lets the picker forward into
 * this shell for anyone, signed in or not, and they'd see an empty nav with no
 * way to sign in — this module has no other auth gate anywhere.
 */
export function AccommodationLayout() {
  const {
    isAuthenticated,
    isLoading: isAuthLoading,
    login,
    logout,
  } = useAuth();
  const me = useMe(isAuthenticated);
  const p = me.data;
  const authorized = isAuthenticated && canSeeAccommodation(p);
  const canLoadModule = authorized && !me.isLoading && !me.isError;
  const { eventSlug, event, isLoading } = useOperationalEvent(canLoadModule);
  const profile = useMyProfile(canLoadModule);
  const hotels = useEventHotels(event?.id ?? "", canLoadModule);

  const hotelItems = [
    ...(hotels.data ?? []).map((h) => ({ id: h.id, name: h.name })),
    { id: NO_HOTEL, name: "Без настаняване" },
  ];

  /**
   * The nav as data rather than markup, because it is now rendered twice —
   * as a horizontal bar on wide screens and inside the mobile drawer. Every
   * entry is scope-gated, and duplicating those conditions across two JSX
   * trees is exactly how a phone ends up offering a screen the API will 403
   * on (or hiding one an admin is entitled to). One list, two renderers.
   */
  const navEntries: NavEntry[] = [
    {
      kind: "link",
      label: "Начало",
      to: "/accommodation/$eventSlug",
      params: { eventSlug },
      exact: true,
    },
    // Hotel desk's screen, but an admin holds manage:accommodation without the
    // rooms scope and must still reach it (spec §6: admin sees everything).
    // The backing projection accepts any operational scope, so gating on rooms
    // alone denied admins a screen the API would have served.
    ...(canManageRooms(p) || canManageAccommodation(p)
      ? ([
          {
            kind: "group",
            label: "Участници",
            items: [
              {
                label: "Всички",
                to: "/accommodation/$eventSlug/participants",
                params: { eventSlug },
              },
              ...hotelItems.map((h) => ({
                label: h.name,
                to: "/accommodation/$eventSlug/participants",
                params: { eventSlug },
                search: { hotel: h.id },
              })),
            ],
          },
        ] satisfies NavEntry[])
      : []),
    // GET /events/:eventId/accommodation/board is `manage:accommodation` only —
    // admin, not `manage:accommodation:rooms` (accommodation-routes.ts). Gating
    // on `canManageRooms` here would hide the link from the admin account that
    // can actually use it and show it to the hotel desk account that would 403.
    ...(canManageAccommodation(p)
      ? ([
          {
            kind: "link",
            label: "Хотели и групи",
            to: "/accommodation/$eventSlug/hotels-groups",
            params: { eventSlug },
          },
        ] satisfies NavEntry[])
      : []),
    // Same reasoning: the per-hotel board and rooms GETs are
    // requireAnyScope("manage:accommodation:rooms", "manage:accommodation"), so
    // an admin may view the room manager. Only the room writes are rooms-only,
    // and those gate themselves.
    ...(canManageRooms(p) || canManageAccommodation(p)
      ? ([
          {
            kind: "group",
            label: "Настаняване",
            items: (hotels.data ?? []).map((h) => ({
              label: h.name,
              to: "/accommodation/$eventSlug/rooms/$eventHotelId",
              params: { eventSlug, eventHotelId: h.id },
            })),
          },
        ] satisfies NavEntry[])
      : []),
    ...(canManageBoarding(p)
      ? ([
          {
            kind: "group",
            label: "Автобуси",
            items: [
              {
                label: "Качване в автобуса",
                to: "/accommodation/$eventSlug/bus-boarding",
                params: { eventSlug },
              },
              {
                label: "В автобуса",
                to: "/accommodation/$eventSlug/in-bus",
                params: { eventSlug },
              },
            ],
          },
        ] satisfies NavEntry[])
      : []),
    ...(canManageArrivals(p)
      ? ([
          {
            kind: "link",
            label: "Регистратура",
            to: "/accommodation/$eventSlug/registry",
            params: { eventSlug },
          },
        ] satisfies NavEntry[])
      : []),
    ...(canManageAccommodation(p)
      ? ([
          {
            kind: "link",
            label: "Всички данни",
            to: "/accommodation/$eventSlug/all-data",
            params: { eventSlug },
          },
          {
            kind: "link",
            label: "Статистики",
            to: "/accommodation/$eventSlug/statistics",
            params: { eventSlug },
          },
        ] satisfies NavEntry[])
      : []),
  ];

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-[1600px] items-center gap-3 px-4 py-3 lg:gap-6">
          {/* Drawer trigger leads on small screens: with eight scope-gated
              entries (several of them hotel lists that grow with the event)
              there is no width at which this nav honestly fits a phone, so
              below `lg` it moves into a sheet instead of wrapping into a
              column beside the logo. */}
          {authorized ? (
            <MobileNav
              entries={navEntries}
              eventName={event?.name ?? null}
              userName={profile.data?.name ?? ""}
              onSignOut={() => logout()}
            />
          ) : null}

          <Link to="/" className="shrink-0">
            <Logo compact />
          </Link>

          {authorized ? (
            <nav className="hidden items-center gap-1 text-sm lg:flex">
              {navEntries.map((entry) =>
                entry.kind === "link" ? (
                  <NavLink
                    key={entry.label}
                    to={entry.to}
                    params={entry.params}
                    exact={entry.exact}
                  >
                    {entry.label}
                  </NavLink>
                ) : (
                  <NavDropdown key={entry.label} label={entry.label}>
                    {entry.items.map((item) => (
                      <DropdownMenuItem key={`${item.label}-${item.to}`} asChild>
                        <Link
                          to={item.to}
                          params={item.params}
                          search={item.search}
                        >
                          {item.label}
                        </Link>
                      </DropdownMenuItem>
                    ))}
                  </NavDropdown>
                ),
              )}
            </nav>
          ) : null}

          <div className="ml-auto flex min-w-0 items-center gap-2">
            {/* The event's short name only: the full name and everything else
                about the session live in the account menu, so the nav keeps
                the width. On small screens the drawer leads with the event. */}
            {authorized ? (
              isLoading ? (
                <Skeleton className="hidden h-5 w-20 lg:block" />
              ) : (
                <Link
                  to="/accommodation"
                  className="hidden whitespace-nowrap rounded-md px-2 py-1 text-sm font-medium text-muted-foreground hover:text-foreground lg:block"
                  title={event ? `${event.name} — смени събитие` : "Смени събитие"}
                >
                  {eventBarLabel(event)}
                </Link>
              )
            ) : null}
            {isAuthenticated ? (
              <AccountMenu
                userName={profile.data?.name ?? ""}
                eventName={authorized ? (event?.name ?? null) : null}
                onSignOut={() => logout()}
              />
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-6">
        <AccommodationGate
          authenticated={isAuthenticated}
          authorized={authorized}
          loading={isAuthLoading || (isAuthenticated && me.isLoading)}
          error={isAuthenticated && me.isError ? me.error : undefined}
          principal={p}
          onSignIn={() => login()}
          onRetry={() => void me.refetch()}
          retrying={me.isFetching}
        >
          <Outlet />
        </AccommodationGate>
      </main>
    </div>
  );
}

/**
 * Gates the module's content on auth, distinguishing the two failure states
 * honestly (spec/Task 11 finding #1):
 * - not signed in at all — offer sign-in;
 * - signed in but holding none of the four operational scopes — say so,
 *   because signing in again changes nothing; the role is assigned in Logto.
 */
function AccommodationGate({
  authenticated,
  authorized,
  loading,
  error,
  principal,
  onSignIn,
  onRetry,
  retrying,
  children,
}: {
  authenticated: boolean;
  authorized: boolean;
  loading: boolean;
  error: unknown;
  principal: Principal | undefined;
  onSignIn: () => void;
  onRetry: () => void;
  retrying: boolean;
  children: ReactNode;
}) {
  if (loading) {
    return <BackofficeAccessScreen state="loading" />;
  }

  if (!authenticated) {
    return <BackofficeAccessScreen state="login" onLogin={onSignIn} />;
  }

  if (error) {
    return (
      <BackofficeAccessScreen
        state="error"
        error={error}
        onRetry={onRetry}
        onLogin={onSignIn}
        retrying={retrying}
      />
    );
  }

  if (!authorized) {
    return principal ? (
      <BackofficeAccessScreen
        state="module-denied"
        moduleId="accommodation"
        principal={principal}
      />
    ) : (
      <BackofficeAccessScreen state="no-access" />
    );
  }

  return <>{children}</>;
}

function NavLink({
  to,
  params,
  exact,
  children,
}: {
  to: string;
  params: Record<string, string>;
  exact?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      params={params}
      activeOptions={{ exact: Boolean(exact) }}
      className="whitespace-nowrap rounded-md px-3 py-2 font-medium text-muted-foreground transition-colors hover:text-foreground"
      activeProps={{
        className:
          "rounded-md px-3 py-2 font-medium text-primary border-b-2 border-primary",
      }}
    >
      {children}
    </Link>
  );
}

function NavDropdown({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="whitespace-nowrap rounded-md px-3 py-2 font-medium text-muted-foreground transition-colors hover:text-foreground">
        {label} ▾
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The event in the top bar: its short name, else the full name cut to fit. */
function eventBarLabel(event: { name: string; shortName: string | null } | null | undefined): string {
  if (!event) return "—";
  if (event.shortName) return event.shortName;
  return event.name.length > 10 ? `${event.name.slice(0, 10).trimEnd()}…` : event.name;
}

/** "Петър Тошев" → "ПТ"; one name → its first letter. */
function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

/**
 * Everything about the session behind one small button: who is signed in,
 * the full event name with a way to switch, the dashboard and sign-out. Keeps
 * the top bar's right side narrow so the module nav fits on one line.
 */
function AccountMenu({
  userName,
  eventName,
  onSignOut,
}: {
  userName: string;
  /** `null` while the principal can't use the module (no event context). */
  eventName: string | null;
  onSignOut: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex shrink-0 items-center gap-1 rounded-full border border-border bg-background py-1 pr-2 pl-1 text-xs font-semibold hover:bg-muted"
        aria-label="Акаунт"
        title={userName || "Акаунт"}
      >
        <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-primary">
          {initialsOf(userName)}
        </span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {userName ? (
          <>
            <DropdownMenuLabel className="truncate">{userName}</DropdownMenuLabel>
            <DropdownMenuSeparator />
          </>
        ) : null}
        {eventName ? (
          <>
            <DropdownMenuLabel className="font-normal">
              <span className="block text-xs text-muted-foreground">Състезание</span>
              <span className="block text-sm whitespace-normal">{eventName}</span>
            </DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <Link to="/accommodation">
                <ArrowLeftRight />
                Смени състезанието
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem asChild>
          <Link to="/">
            <LayoutDashboard />
            Към таблото
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onSignOut}>
          <LogOut />
          Изход
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
