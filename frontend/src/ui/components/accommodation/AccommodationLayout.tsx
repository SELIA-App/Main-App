import { useState, type ReactNode } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { LogIn, LogOut, Menu } from "lucide-react";
import { isOrganizer, useMe, useMyProfile } from "@/application/me";
import { useEventHotels } from "@/application/accommodation";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import { useAuth } from "@/ui/hooks/useAuth";
import { Button } from "@/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import { ThemeToggle } from "@/ui/components/ThemeToggle";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { ModuleSidebarShell } from "@/ui/components/ModuleSidebarShell";
import { AccommodationSidebarNav } from "./AccommodationSidebar";
import {
  canManageAccommodation,
  canManageArrivals,
  canManageBoarding,
  canManageRooms,
  canSeeAccommodation,
} from "./scopes";
import { NO_HOTEL } from "@/ui/lib/filtering";

export interface NavTarget {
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
export type NavEntry =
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
  const { isAuthenticated, login, logout } = useAuth();
  const { eventSlug, event, isLoading } = useOperationalEvent();
  const me = useMe(isAuthenticated);
  const profile = useMyProfile(isAuthenticated);
  const hotels = useEventHotels(event?.id ?? "");
  const p = me.data;
  const authorized = isAuthenticated && canSeeAccommodation(p);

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

  // Organizers get the nav as a left sidebar (matching AdminLayout beside the
  // module rail); desk staff keep the legacy top nav they already know.
  if (authorized && isOrganizer(p)) {
    return (
      <ModuleSidebarShell
        title="Логистика"
        subtitle={
          <Link
            to="/accommodation"
            className="truncate text-xs text-muted-foreground hover:text-foreground"
            title="Смени събитие"
          >
            {event?.name ?? "—"} · смени събитие
          </Link>
        }
        nav={<AccommodationSidebarNav entries={navEntries} />}
      >
        <main className="w-full px-4 py-6">
          <Outlet />
        </main>
      </ModuleSidebarShell>
    );
  }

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

          <Link to="/accommodation" className="shrink-0">
            <Logo />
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

          <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
            {/* The event name is the drawer's job on small screens — it is the
                first thing in there — so it is dropped from the bar rather
                than truncated to a couple of characters. */}
            {authorized ? (
              isLoading ? (
                <Skeleton className="hidden h-5 w-32 lg:block" />
              ) : (
                <Link
                  to="/accommodation"
                  className="hidden max-w-[16rem] truncate text-sm text-muted-foreground hover:text-foreground lg:block"
                  title="Смени събитие"
                >
                  {event?.name ?? "—"}
                </Link>
              )
            ) : null}
            <ThemeToggle />
            {isAuthenticated ? (
              <>
                <span className="hidden max-w-[12rem] truncate text-sm text-muted-foreground lg:inline">
                  {profile.data?.name ?? ""}
                </span>
                {/* Sign-out lives in the drawer on small screens; repeating it
                    in the bar costs the width the logo needs. */}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="hidden lg:inline-flex"
                  onClick={() => logout()}
                >
                  <LogOut /> Изход
                </Button>
              </>
            ) : (
              <Button type="button" size="sm" onClick={() => login()}>
                <LogIn /> Вход
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-6">
        <AccommodationGate
          authenticated={isAuthenticated}
          authorized={authorized}
          loading={me.isLoading}
          onSignIn={() => login()}
          onSignOut={() => logout()}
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
  onSignIn,
  onSignOut,
  children,
}: {
  authenticated: boolean;
  authorized: boolean;
  loading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  if (!authenticated) {
    return (
      <Card className="mx-auto max-w-md">
        <CardHeader>
          <CardTitle>Вход за оператори</CardTitle>
          <CardDescription>
            Този раздел е достъпен само за служители с оперативна роля —
            настаняване, стаи, автобус или регистратура. Влезте с работния си
            акаунт, за да продължите.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" onClick={onSignIn}>
            <LogIn /> Вход
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!authorized) {
    return (
      <Card className="mx-auto max-w-md border-destructive">
        <CardHeader>
          <CardTitle>Нямате оперативни права</CardTitle>
          <CardDescription>
            Акаунтът Ви е удостоверен, но в текущата сесия няма нито една от
            ролите за този модул (настаняване, стаи, автобус, регистратура).
            <br />
            <br />
            <strong>Ако правата Ви са били добавени току-що</strong>, излезте и
            влезте отново — правата се вписват в токена при вход, така че
            текущата сесия още не ги вижда. Ако и след това виждате това
            съобщение, ролята Ви трябва да бъде зададена в Logto.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-4">
          {/*
            Sign-out is the actionable control here, not an afterthought: the
            most common cause of this screen is a token minted before the role
            was granted, and only a fresh sign-in re-mints it. A refresh-token
            grant cannot add scopes the original authorization never requested.
          */}
          <Button type="button" onClick={onSignOut}>
            <LogOut className="mr-2 h-4 w-4" />
            Излез и влез отново
          </Button>
          <Link to="/" className="text-sm text-primary hover:underline">
            Към началната страница
          </Link>
        </CardContent>
      </Card>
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
      className="rounded-md px-3 py-2 font-medium text-muted-foreground transition-colors hover:text-foreground"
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
      <DropdownMenuTrigger className="rounded-md px-3 py-2 font-medium text-muted-foreground transition-colors hover:text-foreground">
        {label} ▾
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
