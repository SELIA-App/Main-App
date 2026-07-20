import { useState } from "react";
import { ThemeToggle } from "@/ui/components/ThemeToggle";
import {
  Display,
  Eyebrow,
  Lead,
  Muted,
  PageTitle,
  SectionLabel,
} from "@/ui/components/ui/typography";

type Accent = "blue" | "green" | "purple";

/** Titled section wrapper used throughout the styleguide. */
function Demo({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b py-10">
      <SectionLabel className="mb-6 text-muted-foreground">{title}</SectionLabel>
      {children}
    </section>
  );
}

export function StyleguidePage() {
  const [accent, setAccent] = useState<Accent>("blue");

  function pickAccent(a: Accent) {
    setAccent(a);
    if (a === "blue") delete document.documentElement.dataset.accent;
    else document.documentElement.dataset.accent = a;
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-4xl px-6 py-10">
        <header className="mb-8 flex items-center justify-between gap-4">
          <div>
            <Eyebrow>SELIA · Design system</Eyebrow>
            <PageTitle className="mt-2">Styleguide</PageTitle>
          </div>
          <div className="flex items-center gap-2">
            {(["blue", "green", "purple"] as Accent[]).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => pickAccent(a)}
                aria-pressed={accent === a}
                className="size-7 rounded-full border-2"
                style={{
                  background:
                    a === "blue"
                      ? "#1b6bb2"
                      : a === "green"
                        ? "#2d9746"
                        : "#7e5ea4",
                  borderColor: accent === a ? "var(--foreground)" : "transparent",
                }}
                aria-label={`Accent ${a}`}
              />
            ))}
            <ThemeToggle />
          </div>
        </header>

        <Demo title="Typography">
          <div className="space-y-4">
            <Display>Един процес. Два входа.</Display>
            <PageTitle>Регистрация за събитие</PageTitle>
            <Eyebrow>SELIA · Платформа за регистрации</Eyebrow>
            <SectionLabel>Моите регистрации</SectionLabel>
            <Lead>
              Изберете кой поток да разгледате. Участническият и административният
              модул са отделни приложения.
            </Lead>
            <Muted>Плащането се извършва офлайн.</Muted>
          </div>
        </Demo>
      </div>
    </div>
  );
}
