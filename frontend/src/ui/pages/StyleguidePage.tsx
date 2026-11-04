import { useState } from "react";
import { Banknote, Inbox, Landmark } from "lucide-react";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { OpsTable } from "@/ui/components/accommodation/OpsTable";
import { ChartDataBlock } from "@/ui/components/charts/ChartDataBlock";
import { LeavingRing } from "@/ui/components/LeavingRing";
import { LiveRefreshIndicator } from "@/ui/components/LiveRefreshIndicator";
import { PieStat } from "@/ui/components/charts/PieStat";
import { MEAT_COLOR, VEGETARIAN_COLOR, colorize, rampColor } from "@/ui/lib/chartColors";
import { Stepper } from "@/ui/components/registration/Stepper";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Combobox } from "@/ui/components/ui/combobox";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { RadioCardGroup } from "@/ui/components/ui/radio-card-group";
import { SectionCard } from "@/ui/components/ui/section-card";
import { StatTile } from "@/ui/components/ui/stat-tile";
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
  const [pay, setPay] = useState("bank");
  const [school, setSchool] = useState("");
  const [demoNow] = useState(() => Date.now());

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
            <Eyebrow>SELIA · Дизайн система</Eyebrow>
            <PageTitle className="mt-2">Ръководство за стил</PageTitle>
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
                aria-label={`Акцентен цвят: ${{ blue: "син", green: "зелен", purple: "лилав" }[a]}`}
              />
            ))}
          </div>
        </header>

        <Demo title="Типография">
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

        <Demo title="Бутони">
          <div className="flex flex-wrap items-center gap-3">
            <Button size="xl">Нова регистрация</Button>
            <Button>Запази</Button>
            <Button variant="secondary">Вторичен</Button>
            <Button variant="outline">Контур</Button>
            <Button variant="ghost">Без фон</Button>
            <Button variant="destructive">Изтрий</Button>
            <Button variant="link">Връзка</Button>
            <Button size="sm">Малък</Button>
          </div>
        </Demo>

        <Demo title="Етикети">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>По подразбиране</Badge>
            <Badge variant="success">Потвърдена</Badge>
            <Badge variant="yellow">Чакаща</Badge>
            <Badge variant="destructive-outline">Отказана (участник)</Badge>
            <Badge variant="destructive">Отказана (админ)</Badge>
            <Badge variant="neutral">Присъства</Badge>
            <Badge variant="secondary">Вторичен</Badge>
            <Badge variant="outline">Контур</Badge>
          </div>
        </Demo>

        <Demo title="Статистически показатели">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatTile label="Регистрации" value="128" />
            <StatTile label="Потвърдени" value="97" tone="success" />
            <StatTile label="Присъстващи" value="0" tone="muted" />
          </div>
        </Demo>

        <Demo title="Секционна карта">
          <SectionCard
            title="Категории"
            actions={
              <Button variant="outline" size="sm">
                Нова
              </Button>
            }
          >
            <Muted>Съдържание на панела.</Muted>
          </SectionCard>
        </Demo>

        <Demo title="Празно състояние">
          <EmptyState
            icon={Inbox}
            title="Няма регистрации"
            description="Когато се запишете за събитие, то ще се появи тук."
            action={<Button>Нова регистрация</Button>}
          />
        </Demo>

        <Demo title="Карти за избор">
          <RadioCardGroup
            value={pay}
            onChange={setPay}
            options={[
              {
                value: "bank",
                label: "Банков превод",
                description: "По проформа фактура",
                icon: Landmark,
              },
              {
                value: "cash",
                label: "В брой",
                description: "Плащане на място",
                icon: Banknote,
              },
            ]}
          />
        </Demo>

        <Demo title="Падащ списък с търсене">
          <div className="max-w-sm">
            <Combobox
              value={school}
              onChange={setSchool}
              placeholder="Изберете училище…"
              searchPlaceholder="Търсене на училище…"
              options={[
                {
                  value: "1",
                  label: 'Средно училище "Христо Ботев"',
                  badge: 'СУ "Христо Ботев"',
                  keywords: ['СУ "Христо Ботев"'],
                },
                {
                  value: "2",
                  label: 'Природо-математическа гимназия "Акад. Иван Ценов"',
                  badge: "ПМГ",
                  keywords: ["ПМГ"],
                },
                { value: "3", label: '135 СУ "Ян Амос Коменски"' },
                {
                  value: "4",
                  label: 'Национална природоматематическа гимназия "Акад. Любомир Чакалов"',
                  badge: "НПМГ",
                  keywords: ["НПМГ"],
                },
                { value: "5", label: 'ГПЧЕ "Йордан Радичков"' },
              ]}
            />
          </div>
        </Demo>

        <Demo title="Заглавна част на страница">
          <PageHeader
            eyebrow="Нова регистрация"
            title="Регистрация за събитие"
            description="Изберете събитие, за да започнете."
            actions={<Button>Действие</Button>}
          />
        </Demo>

        <Demo title="Стъпки — вертикално / хоризонтално">
          <div className="grid gap-10 sm:grid-cols-2">
            <Stepper
              orientation="vertical"
              current={1}
              steps={["Акаунт", "Профил", "Логистика", "Преглед"]}
              descriptions={[
                "Влизане",
                "Училище и категория",
                "Тениска, транспорт",
                "Такси и плащане",
              ]}
            />
            <Stepper
              current={1}
              steps={["Акаунт", "Профил", "Логистика", "Преглед"]}
            />
          </div>
        </Demo>

        <Demo title="Обновяване на живо">
          <div className="flex items-center gap-6" data-demo="live">
            <LiveRefreshIndicator
              status={{ updatedAt: demoNow, fetching: false, failed: false, intervalMs: 10_000 }}
            />
            <LiveRefreshIndicator
              status={{ updatedAt: demoNow, fetching: true, failed: false, intervalMs: 10_000 }}
            />
            <LiveRefreshIndicator
              status={{ updatedAt: demoNow - 6_000, fetching: false, failed: true, intervalMs: 10_000 }}
            />
          </div>
          <div className="mt-6">
            <OpsTable
              columns={[
                { id: "code", header: "КОД", accessorFn: (r: { code: string; name: string }) => r.code },
                {
                  id: "name",
                  header: "ИМЕ",
                  accessorFn: (r: { code: string; name: string }) => r.name,
                  cell: ({ row }) => (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="font-medium">{row.original.name}</span>
                      {row.original.code === "11741" ? <LeavingRing startedAt={demoNow} /> : null}
                    </span>
                  ),
                },
              ]}
              rows={[
                { code: "11740", name: "Мария" },
                { code: "11741", name: "Иван (вече не отговаря на филтъра)" },
              ]}
              rowKey={(r) => r.code}
              rowTint={(r) => (r.code === "11741" ? "bg-success/10 live-highlight-bg" : "")}
              rowOverlay={(r) => (r.code === "11741" ? "live-highlight-ring" : "")}
            />
          </div>
        </Demo>

        <Demo title="Графики">
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <ChartDataBlock
              title="Класове"
              chart={
                <PieStat
                  slices={colorize([
                    { label: "7. клас", value: 41 },
                    { label: "8. клас", value: 55 },
                    { label: "9. клас", value: 38 },
                    { label: "10. клас", value: 30 },
                    { label: "11. клас", value: 22 },
                    { label: "12. клас", value: 17 },
                    { label: "13. клас", value: 2 },
                    { label: "Без клас", value: 9, unknown: true },
                  ])}
                />
              }
              data={<p className="text-sm">Числата</p>}
            />
            <ChartDataBlock
              title="Храна"
              info="Само участниците с настаняване от организаторите."
              chart={
                <PieStat
                  donut
                  slices={colorize([
                    { label: "Месо", value: 160, color: MEAT_COLOR },
                    { label: "Вегетарианско", value: 24, color: VEGETARIAN_COLOR },
                  ])}
                />
              }
              data={<p className="text-sm">Числата</p>}
            />
            <ChartDataBlock
              title="Тениски"
              chart={
                <div className="grid gap-5 sm:grid-cols-2">
                  {(["blue", "red"] as const).map((hue) => (
                    <PieStat
                      key={hue}
                      caption={hue === "blue" ? "Мъжки" : "Дамски"}
                      donut
                      size={180}
                      slices={["XS", "S", "M", "L", "XL", "XXL"].map((label, i) => ({
                        label,
                        value: [6, 18, 30, 24, 12, 4][i]!,
                        color: rampColor(hue, i, 6),
                      }))}
                    />
                  ))}
                </div>
              }
              data={<p className="text-sm">Числата</p>}
            />
          </div>
        </Demo>
      </div>
    </div>
  );
}
