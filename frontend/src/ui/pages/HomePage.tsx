import { Link } from "@tanstack/react-router";
import { ArrowRight, BedDouble, ClipboardList, ShieldCheck } from "lucide-react";
import { DemoBanner } from "../components/DemoBanner";
import { Logo } from "../components/Logo";
import { ThemeToggle } from "../components/ThemeToggle";
import { Display, Eyebrow } from "../components/ui/typography";

export function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <div className="h-1.5 w-full bg-destructive" />
      <DemoBanner />

      <div className="mx-auto flex w-full max-w-5xl justify-end px-4 pt-4">
        <ThemeToggle />
      </div>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-12">
        <div className="mb-10 text-center">
          <div className="mb-6 flex justify-center">
            <Logo />
          </div>
          <Eyebrow className="mb-3">SELIA · Платформа за регистрации</Eyebrow>
          <Display className="mx-auto max-w-3xl">
            Демо на регистрационната платформа
          </Display>
          <p className="mx-auto mt-4 max-w-2xl text-muted-foreground">
            Изберете кой поток искате да разгледате. Модулите са отделни
            приложения — участнически, административен и оперативен.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Participant demo — light. Enters at the dashboard (home). */}
          <Link
            to="/me"
            className="group relative flex flex-col overflow-hidden rounded-2xl border bg-card p-8 shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl"
          >
            <span className="absolute inset-x-0 top-0 h-1.5 bg-primary" />
            <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-accent text-primary">
              <ClipboardList className="h-7 w-7" />
            </span>
            <h2 className="mt-5 text-2xl font-bold tracking-tight">
              Регистрация
            </h2>
            <p className="mt-2 flex-1 text-sm text-muted-foreground">
              Погледът на участника: избор на събитие и категория, попълване на
              данни и записване. Вход при подаване на регистрацията.
            </p>
            <span className="mt-6 inline-flex items-center gap-2 font-semibold text-primary">
              Отвори демото
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>

          {/* Admin demo — dark / console */}
          <Link
            to="/admin"
            className="group relative flex flex-col overflow-hidden rounded-2xl border border-transparent bg-[#12100e] p-8 text-white/70 shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl"
          >
            <span className="absolute inset-x-0 top-0 h-1.5 bg-destructive" />
            <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-white/10 text-white">
              <ShieldCheck className="h-7 w-7" />
            </span>
            <h2 className="mt-5 text-2xl font-bold tracking-tight text-white">
              Административен панел
            </h2>
            <p className="mt-2 flex-1 text-sm text-white/60">
              Конзолата на организатора: типове събития, категории, управление
              на събития и преглед на участници. Изисква администраторски вход.
            </p>
            <span className="mt-6 inline-flex items-center gap-2 font-semibold text-white">
              Отвори конзолата
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>

          {/*
            Accommodation & logistics — the day-of operational console. Spans
            both columns rather than becoming a third narrow card: its audience
            is neither participants nor organizers but hotel, bus and desk staff
            working the event live, so it reads as its own thing.

            `data-accent="green"` re-scopes --primary for this subtree (see
            index.css), giving the module its own identity through the existing
            token system instead of hardcoded colours.
          */}
          <Link
            to="/accommodation"
            data-accent="green"
            className="group relative flex flex-col overflow-hidden rounded-2xl border bg-card p-8 shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl sm:flex-row sm:items-center sm:gap-8 md:col-span-2"
          >
            <span className="absolute inset-x-0 top-0 h-1.5 bg-primary" />
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
              <BedDouble className="h-7 w-7" />
            </span>
            <div className="mt-5 flex-1 sm:mt-0">
              <h2 className="text-2xl font-bold tracking-tight">
                Настаняване и логистика
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Оперативната конзола за деня на събитието: регистратура,
                качване в автобусите, хотели, групи и стаи. Изисква оперативна
                роля.
              </p>
            </div>
            <span className="mt-6 inline-flex shrink-0 items-center gap-2 font-semibold text-primary sm:mt-0">
              Отвори модула
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
