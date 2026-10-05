import type { ComponentType } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import {
  Calendar,
  GraduationCap,
  Hotel,
  Layers,
  LogIn,
  UserX,
} from "lucide-react";
import { isAdmin, isOrganizer, useMe } from "@/application/me";
import { canManageAccommodation } from "./accommodation/scopes";
import { useAuth } from "../hooks/useAuth";
import { DemoBanner } from "./DemoBanner";
import { ModuleSidebarShell } from "./ModuleSidebarShell";
import { Button } from "./ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "./ui/sidebar";
import { Skeleton } from "./ui/skeleton";

const NAV: {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  match: (pathname: string) => boolean;
  visible?: (principal: Parameters<typeof isAdmin>[0]) => boolean;
}[] = [
  {
    to: "/admin",
    label: "Събития",
    icon: Calendar,
    match: (p) => p === "/admin" || p.startsWith("/admin/events"),
  },
  {
    to: "/admin/catalog",
    label: "Типове събития",
    icon: Layers,
    match: (p) => p.startsWith("/admin/catalog"),
  },
  {
    to: "/admin/empty-accounts",
    label: "Профили без регистрации",
    icon: UserX,
    match: (p) => p.startsWith("/admin/empty-accounts"),
  },
  {
    to: "/admin/schools",
    label: "Училища",
    icon: GraduationCap,
    match: (p) => p.startsWith("/admin/schools"),
    visible: isOrganizer,
  },
  {
    to: "/admin/hotels",
    label: "Хотели",
    icon: Hotel,
    match: (p) => p.startsWith("/admin/hotels"),
    visible: canManageAccommodation,
  },
];

export function AdminLayout() {
  const { isAuthenticated, login } = useAuth();
  const me = useMe(isAuthenticated);
  const authorized = isAuthenticated && isAdmin(me.data);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isSchoolsPage = pathname.startsWith("/admin/schools");
  const canManageSchools = isOrganizer(me.data);
  const isHotelsPage = pathname.startsWith("/admin/hotels");
  const canManageHotels = canManageAccommodation(me.data);

  return (
    <ModuleSidebarShell
      title="Админ"
      nav={
        authorized ? (
          <SidebarGroup>
            <SidebarMenu>
              {NAV.map((item) => {
                if (item.visible && !item.visible(me.data)) return null;
                const Icon = item.icon;
                const active = item.match(pathname);
                return (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton asChild isActive={active}>
                      <Link to={item.to}>
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ) : null
      }
    >
      <DemoBanner />
      <main className="flex-1 min-w-0 max-w-full p-4 lg:p-8">
        <div className="mx-auto w-full max-w-6xl min-w-0">
          {!isAuthenticated ? (
            <Card className="max-w-md">
              <CardHeader>
                <CardTitle>Вход за администратори</CardTitle>
                <CardDescription>
                  Тази секция изисква автентикация с администраторски профил.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button onClick={() => void login()}>
                  <LogIn className="mr-2 h-4 w-4" />
                  Вход с Logto
                </Button>
              </CardContent>
            </Card>
          ) : me.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : !authorized ? (
            <Card className="max-w-md">
              <CardHeader>
                <CardTitle>Нямате достъп</CardTitle>
                <CardDescription>
                  Профилът ви няма администраторски права. Свържете се с
                  организаторите, ако смятате, че това е грешка.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : isSchoolsPage && !canManageSchools ? (
            <Card className="max-w-md">
              <CardHeader>
                <CardTitle>Нямате достъп</CardTitle>
                <CardDescription>
                  Управлението на училищния справочник е достъпно само за
                  организатори.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : isHotelsPage && !canManageHotels ? (
            <Card className="max-w-md">
              <CardHeader>
                <CardTitle>Нямате достъп</CardTitle>
                <CardDescription>
                  Управлението на справочника с хотели изисква права за
                  настаняване.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : (
            <Outlet />
          )}
        </div>
      </main>
    </ModuleSidebarShell>
  );
}
