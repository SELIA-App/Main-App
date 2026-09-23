import type { ComponentType } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import {
  ArrowLeft,
  Calendar,
  ChevronsUpDown,
  Layers,
  LogIn,
  LogOut,
} from "lucide-react";
import { isAdmin, useMe, useMyProfile } from "@/application/me";
import { useAuth } from "../hooks/useAuth";
import { DemoBanner } from "./DemoBanner";
import { ThemeToggle } from "./ThemeToggle";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Button } from "./ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Separator } from "./ui/separator";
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
import { Skeleton } from "./ui/skeleton";

const NAV: {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  match: (pathname: string) => boolean;
}[] = [
  {
    to: "/admin",
    label: "Events",
    icon: Calendar,
    match: (p) => p === "/admin" || p.startsWith("/admin/events"),
  },
  {
    to: "/admin/catalog",
    label: "Defaults",
    icon: Layers,
    match: (p) => p.startsWith("/admin/catalog"),
  },
];

export function AdminLayout() {
  const { isAuthenticated, login, logout } = useAuth();
  const me = useMe(isAuthenticated);
  const authorized = isAuthenticated && isAdmin(me.data);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navItems = NAV;

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild>
                <Link to="/admin">
                  <span className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary font-black text-primary-foreground">
                    A
                  </span>
                  <div className="grid flex-1 text-left leading-tight">
                    <span className="truncate font-semibold">SELIA</span>
                    <span className="truncate text-xs text-muted-foreground">
                      Console
                    </span>
                  </div>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          {authorized ? (
            <SidebarGroup>
              <SidebarGroupLabel>Platform</SidebarGroupLabel>
              <SidebarMenu>
                {navItems.map(({ to, label, icon: Icon, match }) => (
                  <SidebarMenuItem key={to}>
                    <SidebarMenuButton
                      asChild
                      isActive={match(pathname)}
                      tooltip={label}
                    >
                      <Link to={to}>
                        <Icon />
                        <span>{label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          ) : null}
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <UserMenu
                isAuthenticated={isAuthenticated}
                onSignIn={() => login("/admin")}
                onSignOut={() => logout()}
              />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 h-4" />
          <span className="text-sm font-semibold">SELIA Console</span>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </header>

        <DemoBanner />

        <main className="flex-1 p-4 lg:p-8">
          <div className="mx-auto w-full max-w-6xl">
            <AdminGate
              authorized={authorized}
              loading={me.isLoading}
              authenticated={isAuthenticated}
              onSignIn={() => login("/admin")}
            >
              <Outlet />
            </AdminGate>
          </div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

/** Sidebar-footer account control: profile + sign out, or a sign-in button. */
function UserMenu({
  isAuthenticated,
  onSignIn,
  onSignOut,
}: {
  isAuthenticated: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}) {
  const profile = useMyProfile(isAuthenticated);

  if (!isAuthenticated) {
    return (
      <SidebarMenuButton tooltip="Вход" onClick={onSignIn}>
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
        <DropdownMenuLabel className="font-normal">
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
        <DropdownMenuItem onClick={onSignOut}>
          <LogOut /> Изход
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AdminGate({
  authenticated,
  authorized,
  loading,
  onSignIn,
  children,
}: {
  authenticated: boolean;
  authorized: boolean;
  loading: boolean;
  onSignIn: () => void;
  children: React.ReactNode;
}) {
  if (!authenticated) {
    return (
      <Card className="mx-auto max-w-md">
        <CardHeader>
          <CardTitle>Administrator sign in</CardTitle>
          <CardDescription>
            This console is restricted to organizers. Sign in with an admin
            account to continue.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={onSignIn}>
            <LogIn /> Sign in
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
          <CardTitle>Not authorized</CardTitle>
          <CardDescription>
            Your account lacks the admin role (manage:events /
            manage:registrations). Assign it in the Logto console.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return <>{children}</>;
}
