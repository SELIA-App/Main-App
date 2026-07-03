import { Link } from "@tanstack/react-router";
import { ArrowRight, ClipboardList, ShieldCheck } from "lucide-react";
import { DemoBanner } from "../components/DemoBanner";
import { Logo } from "../components/Logo";

export function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <div className="h-1.5 w-full bg-destructive" />
      <DemoBanner />

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-12">
        <div className="mb-10 text-center">
          <div className="mb-6 flex justify-center">
            <Logo />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            SELIA · Демо на регистрационната платформа
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
            Изберете кой поток искате да разгледате. Двата модула са отделни
            приложения — участнически и административен.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Registration demo — light / participant */}
          <Link
            to="/register"
            className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-8 shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl"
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
            className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 p-8 text-slate-300 shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl"
          >
            <span className="absolute inset-x-0 top-0 h-1.5 bg-destructive" />
            <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-slate-800 text-white">
              <ShieldCheck className="h-7 w-7" />
            </span>
            <h2 className="mt-5 text-2xl font-bold tracking-tight text-white">
              Административен панел
            </h2>
            <p className="mt-2 flex-1 text-sm text-slate-400">
              Конзолата на организатора: типове събития, категории, управление
              на събития и преглед на участници. Изисква администраторски вход.
            </p>
            <span className="mt-6 inline-flex items-center gap-2 font-semibold text-white">
              Отвори конзолата
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
