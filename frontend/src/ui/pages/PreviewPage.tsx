import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import type { EventStatus } from "@/core/entities";
import { RegistrationLayout } from "@/ui/components/RegistrationLayout";
import { Button } from "@/ui/components/ui/button";
import {
  DashboardView,
  type DashboardRegItem,
} from "@/ui/pages/participant/DashboardView";
import {
  RegistrationDetailView,
  type DetailSection,
} from "@/ui/pages/participant/RegistrationDetailView";

/**
 * Dev-only showcase of redesigned authenticated screens, rendered with sample
 * data so the layouts can be reviewed without a Logto login. Not registered in
 * production builds.
 */

const SCREENS = [
  { key: "dashboard", label: "Табло (участник)" },
  { key: "detail", label: "Детайл на регистрация" },
] as const;

type ScreenKey = (typeof SCREENS)[number]["key"];

const SAMPLE_REGS: DashboardRegItem[] = [
  {
    eventId: "e1",
    eventName: "Математика 2026",
    code: "SELIA-2026-4821",
    status: "confirmed",
    attended: false,
    categoryLabel: "Математика",
    roleLabel: "Ученик",
  },
  {
    eventId: "e2",
    eventName: "Информатика · Пролет",
    code: "SELIA-2026-5140",
    status: "waitlisted",
    attended: false,
    categoryLabel: "Programming",
    roleLabel: "Ученик",
  },
  {
    eventId: "e3",
    eventName: "Физика 2025",
    code: "SELIA-2025-3007",
    status: "cancelled",
    attended: false,
    categoryLabel: "Физика",
    roleLabel: "Ученик",
  },
];

const SAMPLE_OPEN: {
  id: string;
  name: string;
  slug: string;
  status: EventStatus;
}[] = [
  { id: "o1", name: "IT 2026", slug: "it-2026", status: "open" },
  { id: "o2", name: "Роботика · Есен", slug: "robotics", status: "open" },
];

const SAMPLE_SECTIONS: DetailSection[] = [
  {
    key: "participant",
    title: "Участник",
    rows: [
      { label: "Роля", value: "Ученик" },
      { label: "Град", value: "Айтос" },
      { label: "Училище", value: 'СУ "Христо Ботев"' },
      { label: "Категория", value: "Математика" },
      { label: "Клас", value: "9" },
    ],
  },
  {
    key: "logistics",
    title: "Логистика",
    rows: [
      { label: "Тениска", value: "L" },
      { label: "Настаняване", value: "Организирано (хотел)" },
      { label: "Транспорт", value: "Организиран — от София" },
      { label: "Хранене", value: "Всеяден" },
    ],
  },
  {
    key: "billing",
    title: "Плащане",
    rows: [
      { label: "Кой плаща", value: "Училище" },
      { label: "ЕИК", value: "123456789" },
      { label: "Фирма", value: 'ОУ "Христо Ботев"' },
    ],
  },
];

export function PreviewPage() {
  const [screen, setScreen] = useState<ScreenKey>("dashboard");

  return (
    <RegistrationLayout wide>
      <div className="mb-8 flex flex-wrap gap-2 rounded-xl border border-dashed bg-card/50 p-2">
        {SCREENS.map((s) => (
          <Button
            key={s.key}
            variant={screen === s.key ? "default" : "ghost"}
            size="sm"
            onClick={() => setScreen(s.key)}
          >
            {s.label}
          </Button>
        ))}
      </div>

      {screen === "dashboard" && (
        <DashboardView
          name="Митьо"
          registrations={SAMPLE_REGS}
          openEvents={SAMPLE_OPEN}
        />
      )}

      {screen === "detail" && (
        <RegistrationDetailView
          eventName="Математика 2026"
          code="SELIA-2026-4821"
          status="confirmed"
          attended={false}
          sections={SAMPLE_SECTIONS}
          back={
            <button
              type="button"
              className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-4" /> Обратно към таблото
            </button>
          }
        />
      )}
    </RegistrationLayout>
  );
}
