import type { ReactNode } from "react";
import { Link, Outlet } from "@tanstack/react-router";
import { useMe, useMyProfile } from "@/application/me";
import { useEventHotels } from "@/application/accommodation";
import { useOperationalEvent } from "@/application/useOperationalEvent";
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
 */
export function AccommodationLayout() {
  const { eventSlug, event, isLoading } = useOperationalEvent();
  const me = useMe();
  const profile = useMyProfile();
  const hotels = useEventHotels(event?.id ?? "");
  const p = me.data;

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

          <div className="ml-auto flex items-center gap-3">
            {isLoading ? (
              <Skeleton className="h-5 w-32" />
            ) : (
              <Link
                to="/accommodation"
                className="text-sm text-muted-foreground hover:text-foreground"
                title="Смени събитие"
              >
                {event?.name ?? "—"}
              </Link>
            )}
            <ThemeToggle />
            <span className="text-sm text-muted-foreground">
              {profile.data?.name ?? ""}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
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
