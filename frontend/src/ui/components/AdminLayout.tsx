import type { ComponentType, ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Calendar,
  LayoutDashboard,
  LogOut,
  Layers,
  LogIn,
  Users,
  ArrowLeft,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { cn } from "@/lib/utils";
import { DemoBanner } from "./DemoBanner";

export type AdminSection = "overview" | "events" | "catalog" | "participants";

const NAV: {
  key: AdminSection;
  label: string;
  hint: string;
  icon: ComponentType<{ className?: string }>;
}[] = [
  { key: "overview", label: "Overview", hint: "Обобщение", icon: LayoutDashboard },
  { key: "events", label: "Events", hint: "Събития", icon: Calendar },
  { key: "catalog", label: "Catalog", hint: "Типове и категории", icon: Layers },
  { key: "participants", label: "Participants", hint: "Участници", icon: Users },
];

const SECTION_TITLES: Record<AdminSection, { title: string; subtitle: string }> = {
  overview: { title: "Overview", subtitle: "Състояние на платформата" },
  events: { title: "Events", subtitle: "Създаване и управление на събития" },
  catalog: {
    title: "Catalog",
    subtitle: "Типове събития, категории и възрастови групи",
  },
  participants: {
    title: "Participants",
    subtitle: "Регистрирани участници по събитие",
  },
};

/**
 * Admin console shell — intentionally a different application from the
 * participant flow: dark sidebar, dense layout, "SELIA Console" identity.
 * `showNav` is off for the pre-auth gate screens.
 */
export function AdminLayout({
  section,
  onSection,
  showNav = true,
  children,
}: {
  section: AdminSection;
  onSection: (s: AdminSection) => void;
  showNav?: boolean;
  children: ReactNode;
}) {
  const { isAuthenticated, login, logout } = useAuth();
  const meta = SECTION_TITLES[section];

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-900">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-800 bg-slate-950 text-slate-300 md:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-800 px-5 py-4">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-destructive font-black text-white">
            A
          </span>
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-tight text-white">
              SELIA
            </div>
            <div className="text-[11px] uppercase tracking-widest text-slate-500">
              Console
            </div>
          </div>
        </div>

        {showNav ? (
          <nav className="flex-1 space-y-1 p-3">
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = section === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => onSection(item.key)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-md border-l-2 px-3 py-2 text-left text-sm transition-colors",
                    active
                      ? "border-destructive bg-slate-800 font-semibold text-white"
                      : "border-transparent text-slate-400 hover:bg-slate-900 hover:text-slate-100",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span className="flex-1">{item.label}</span>
                </button>
              );
            })}
          </nav>
        ) : (
          <div className="flex-1" />
        )}

        <div className="space-y-1 border-t border-slate-800 p-3">
          {isAuthenticated ? (
            <button
              onClick={() => logout()}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-slate-400 transition-colors hover:bg-slate-900 hover:text-slate-100"
            >
              <LogOut className="h-4 w-4" /> Изход
            </button>
          ) : (
            <button
              onClick={() => login("/admin")}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-slate-400 transition-colors hover:bg-slate-900 hover:text-slate-100"
            >
              <LogIn className="h-4 w-4" /> Вход
            </button>
          )}
          <Link
            to="/"
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-slate-500 transition-colors hover:bg-slate-900 hover:text-slate-100"
          >
            <ArrowLeft className="h-4 w-4" /> Изход към таблото
          </Link>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <DemoBanner />

        {/* Mobile brand + nav */}
        <div className="border-b border-slate-200 bg-slate-950 text-slate-300 md:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-sm font-bold text-white">SELIA Console</span>
            {isAuthenticated ? (
              <button onClick={() => logout()} className="text-sm text-slate-400">
                Изход
              </button>
            ) : (
              <button
                onClick={() => login("/admin")}
                className="text-sm text-slate-400"
              >
                Вход
              </button>
            )}
          </div>
          {showNav ? (
            <div className="flex gap-1 overflow-x-auto px-2 pb-2">
              {NAV.map((item) => (
                <button
                  key={item.key}
                  onClick={() => onSection(item.key)}
                  className={cn(
                    "whitespace-nowrap rounded-md px-3 py-1.5 text-sm",
                    section === item.key
                      ? "bg-slate-800 font-semibold text-white"
                      : "text-slate-400",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <header className="border-b border-slate-200 bg-white px-6 py-5">
          <h1 className="text-2xl font-extrabold tracking-tight">{meta.title}</h1>
          <p className="text-sm text-muted-foreground">{meta.subtitle}</p>
        </header>

        <main className="flex-1 p-6">
          <div className="mx-auto max-w-4xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
