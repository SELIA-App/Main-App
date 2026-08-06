import type { ReactNode } from "react";
import { Link, Outlet } from "@tanstack/react-router";
import { LogIn, LogOut } from "lucide-react";
import { useMe, useMyProfile } from "@/application/me";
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
import { Logo } from "@/ui/components/Logo";
import { ThemeToggle } from "@/ui/components/ThemeToggle";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  canManageAccommodation,
  canManageArrivals,
  canManageBoarding,
  canManageRooms,
  canSeeAccommodation,
} from "./scopes";
import { NO_HOTEL } from "@/ui/lib/filtering";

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

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-[1600px] items-center gap-6 px-4 py-3">
          <Link to="/accommodation" className="shrink-0">
            <Logo />
          </Link>

          {authorized ? (
            <nav className="flex flex-wrap items-center gap-1 text-sm">
              <NavLink to="/accommodation/$eventSlug" params={{ eventSlug }} exact>
                Начало
              </NavLink>

              {/* Hotel desk's screen, but an admin holds manage:accommodation
                  without the rooms scope and must still reach it (spec §6: admin
                  sees everything). The backing projection accepts any operational
                  scope, so gating on rooms alone denied admins a screen the API
                  would have served. */}
              {canManageRooms(p) || canManageAccommodation(p) ? (
                <NavDropdown label="Участници">
                  <DropdownMenuItem asChild>
                    <Link
                      to="/accommodation/$eventSlug/participants"
                      params={{ eventSlug }}
                    >
                      Всички
                    </Link>
                  </DropdownMenuItem>
                  {hotelItems.map((h) => (
                    <DropdownMenuItem key={h.id} asChild>
                      <Link
                        to="/accommodation/$eventSlug/participants"
                        params={{ eventSlug }}
                        search={{ hotel: h.id }}
                      >
                        {h.name}
                      </Link>
                    </DropdownMenuItem>
                  ))}
                </NavDropdown>
              ) : null}

              {canManageAccommodation(p) ? (
                // GET /events/:eventId/accommodation/board (the board this link
                // opens) is `manage:accommodation` only — admin, not
                // `manage:accommodation:rooms` (accommodation-routes.ts). Gating
                // on `canManageRooms` here would hide the link from the admin
                // account that can actually use it and show it to the hotel
                // desk account that would 403 on load.
                <NavLink
                  to="/accommodation/$eventSlug/hotels-groups"
                  params={{ eventSlug }}
                >
                  Хотели и групи
                </NavLink>
              ) : null}

              {/* Same reasoning: the per-hotel board and rooms GETs are
                  requireAnyScope("manage:accommodation:rooms",
                  "manage:accommodation"), so an admin may view the room manager.
                  Only the room writes are rooms-only, and those gate themselves. */}
              {canManageRooms(p) || canManageAccommodation(p) ? (
                <NavDropdown label="Настаняване">
                  {(hotels.data ?? []).map((h) => (
                    <DropdownMenuItem key={h.id} asChild>
                      <Link
                        to="/accommodation/$eventSlug/rooms/$eventHotelId"
                        params={{ eventSlug, eventHotelId: h.id }}
                      >
                        {h.name}
                      </Link>
                    </DropdownMenuItem>
                  ))}
                </NavDropdown>
              ) : null}

              {canManageBoarding(p) ? (
                <NavDropdown label="Автобуси">
                  <DropdownMenuItem asChild>
                    <Link
                      to="/accommodation/$eventSlug/bus-boarding"
                      params={{ eventSlug }}
                    >
                      Качване в автобуса
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/accommodation/$eventSlug/in-bus" params={{ eventSlug }}>
                      В автобуса
                    </Link>
                  </DropdownMenuItem>
                </NavDropdown>
              ) : null}

              {canManageArrivals(p) ? (
                <NavLink to="/accommodation/$eventSlug/registry" params={{ eventSlug }}>
                  Регистратура
                </NavLink>
              ) : null}

              {canManageAccommodation(p) ? (
                <NavLink to="/accommodation/$eventSlug/all-data" params={{ eventSlug }}>
                  Всички данни
                </NavLink>
              ) : null}

              {canManageAccommodation(p) ? (
                <NavLink
                  to="/accommodation/$eventSlug/statistics"
                  params={{ eventSlug }}
                >
                  Статистики
                </NavLink>
              ) : null}
            </nav>
          ) : null}

          <div className="ml-auto flex items-center gap-3">
            {authorized ? (
              isLoading ? (
                <Skeleton className="h-5 w-32" />
              ) : (
                <Link
                  to="/accommodation"
                  className="text-sm text-muted-foreground hover:text-foreground"
                  title="Смени събитие"
                >
                  {event?.name ?? "—"}
                </Link>
              )
            ) : null}
            <ThemeToggle />
            {isAuthenticated ? (
              <>
                <span className="text-sm text-muted-foreground">
                  {profile.data?.name ?? ""}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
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
