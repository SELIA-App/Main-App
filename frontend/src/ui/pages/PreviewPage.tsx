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
import {
  AdminParticipantsView,
  type AdminParticipant,
} from "@/ui/pages/admin/views/AdminParticipantsView";
import {
  AdminAdmissionView,
  type AdmissionItem,
} from "@/ui/pages/admin/views/AdminAdmissionView";
import {
  AdminOverviewView,
  type ChecklistItem,
  type OverviewStat,
} from "@/ui/pages/admin/views/AdminOverviewView";
import {
  AdminCatalogView,
  type CatalogCategory,
  type CatalogType,
} from "@/ui/pages/admin/views/AdminCatalogView";

/**
 * Dev-only showcase of redesigned screens, rendered with sample data so the
 * layouts can be reviewed without a Logto login. Not registered in production.
 */

const SCREENS = [
  { key: "dashboard", label: "Табло" },
  { key: "detail", label: "Детайл" },
  { key: "adminOverview", label: "Admin · Overview" },
  { key: "adminParticipants", label: "Admin · Participants" },
  { key: "adminAdmission", label: "Admin · Admission" },
  { key: "adminCatalog", label: "Admin · Catalog" },
] as const;

type ScreenKey = (typeof SCREENS)[number]["key"];

const SAMPLE_REGS: DashboardRegItem[] = [
  { eventId: "e1", eventName: "Математика 2026", code: "SELIA-2026-4821", status: "confirmed", attended: false, categoryLabel: "Математика", roleLabel: "Ученик" },
  { eventId: "e2", eventName: "Информатика · Пролет", code: "SELIA-2026-5140", status: "waitlisted", attended: false, categoryLabel: "Programming", roleLabel: "Ученик" },
  { eventId: "e3", eventName: "Физика 2025", code: "SELIA-2025-3007", status: "cancelled", attended: false, categoryLabel: "Физика", roleLabel: "Ученик" },
];

const SAMPLE_OPEN: { id: string; name: string; slug: string; status: EventStatus }[] = [
  { id: "o1", name: "IT 2026", slug: "it-2026", status: "open" },
  { id: "o2", name: "Роботика · Есен", slug: "robotics", status: "open" },
];

const SAMPLE_SECTIONS: DetailSection[] = [
  { key: "participant", title: "Участник", rows: [
    { label: "Роля", value: "Ученик" },
    { label: "Град", value: "Айтос" },
    { label: "Училище", value: 'СУ "Христо Ботев"' },
    { label: "Категория", value: "Математика" },
    { label: "Клас", value: "9" },
  ] },
  { key: "logistics", title: "Логистика", rows: [
    { label: "Тениска", value: "L" },
    { label: "Настаняване", value: "Организирано (хотел)" },
    { label: "Транспорт", value: "Организиран — от София" },
    { label: "Хранене", value: "Всеяден" },
  ] },
  { key: "billing", title: "Плащане", rows: [
    { label: "Кой плаща", value: "Училище" },
    { label: "ЕИК", value: "123456789" },
    { label: "Фирма", value: 'ОУ "Христо Ботев"' },
  ] },
];

const SAMPLE_PARTICIPANTS: AdminParticipant[] = [
  { id: "p1", code: "24001", name: "Иван Петров", email: "ivan@example.com", phone: "+359 88 123 4567", category: "Математика", role: "Ученик", status: "confirmed", attended: true },
  { id: "p2", code: "24002", name: "Мария Георгиева", email: "maria@example.com", phone: "+359 88 234 5678", category: "Информатика", role: "Ученик", status: "waitlisted", attended: false },
  { id: "p3", code: "24003", name: "Георги Димитров", email: "georgi@example.com", phone: "+359 88 345 6789", category: "Физика", role: "Ученик", status: "confirmed", attended: false },
  { id: "p4", code: "24004", name: "Елена Стоянова", email: "elena@example.com", phone: "+359 88 456 7890", category: "Математика", role: "Ученик", status: "cancelled", attended: false },
];

const SAMPLE_PENDING: AdmissionItem[] = [
  { id: "a1", name: "Никола Иванов", category: "Информатика", role: "Ученик", submitted: "12.03, 14:20" },
  { id: "a2", name: "Виктория Тодорова", category: "Математика", role: "Ученик", submitted: "12.03, 15:05" },
  { id: "a3", name: "Александър Колев", category: "Физика", role: "Ученик", submitted: "13.03, 09:41" },
];

const SAMPLE_STATS: OverviewStat[] = [
  { key: "regs", label: "Registrations", value: 128 },
  { key: "confirmed", label: "Confirmed", value: 97, tone: "success" },
  { key: "pending", label: "Pending admission", value: 6, tone: "warning", hint: "Review →" },
  { key: "checkedin", label: "Checked in", value: 0 },
];

const SAMPLE_CHECKLIST: ChecklistItem[] = [
  { label: "Categories configured", done: true },
  { label: "Scoring criteria set", done: true },
  { label: "Jury assigned", done: false },
  { label: "Registration opened", done: true },
];

const SAMPLE_ACTIVITY = [
  { text: "Иван Петров checked in", when: "2m" },
  { text: "New registration · Математика", when: "18m" },
  { text: "Мария Георгиева waitlisted", when: "1h" },
];

const SAMPLE_TYPES: CatalogType[] = [
  { id: "t1", name: "Състезание", categoryCount: 3 },
  { id: "t2", name: "Олимпиада", categoryCount: 2 },
];
const SAMPLE_CATS: CatalogCategory[] = [
  { id: "c1", typeId: "t1", name: "Математика", groups: ["1–4 клас", "5–7 клас", "8–12 клас"] },
  { id: "c2", typeId: "t1", name: "Информатика", groups: ["5–7 клас", "8–12 клас"] },
  { id: "c3", typeId: "t1", name: "Физика", groups: ["8–12 клас"] },
  { id: "c4", typeId: "t2", name: "Химия", groups: ["8–12 клас"] },
  { id: "c5", typeId: "t2", name: "Биология", groups: ["8–12 клас"] },
];

export function PreviewPage() {
  const [screen, setScreen] = useState<ScreenKey>("dashboard");
  const [selPart, setSelPart] = useState<string | null>("p1");
  const [selType, setSelType] = useState<string | null>("t1");
  const [selCat, setSelCat] = useState<string | null>("c1");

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
        <DashboardView name="Митьо" registrations={SAMPLE_REGS} openEvents={SAMPLE_OPEN} />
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

      {screen === "adminOverview" && (
        <AdminOverviewView
          stats={SAMPLE_STATS}
          checklist={SAMPLE_CHECKLIST}
          activity={SAMPLE_ACTIVITY}
        />
      )}

      {screen === "adminParticipants" && (
        <AdminParticipantsView
          participants={SAMPLE_PARTICIPANTS}
          selectedId={selPart}
          onSelect={setSelPart}
        />
      )}

      {screen === "adminAdmission" && (
        <AdminAdmissionView pending={SAMPLE_PENDING} />
      )}

      {screen === "adminCatalog" && (
        <AdminCatalogView
          types={SAMPLE_TYPES}
          categories={SAMPLE_CATS}
          selectedTypeId={selType}
          selectedCategoryId={selCat}
          onSelectType={(id) => {
            setSelType(id);
            setSelCat(null);
          }}
          onSelectCategory={setSelCat}
        />
      )}
    </RegistrationLayout>
  );
}
