import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { useCurrentTime } from "@/ui/hooks/useCurrentTime";
import { RegistrationLayout } from "@/ui/components/RegistrationLayout";
import { Button } from "@/ui/components/ui/button";
import {
  DashboardView,
  type DashboardRegItem,
  type DashboardViewProps,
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
  AdminOverviewView,
  type ChecklistItem,
  type OverviewStat,
} from "@/ui/pages/admin/views/AdminOverviewView";

/**
 * Dev-only showcase of redesigned screens, rendered with sample data so the
 * layouts can be reviewed without a Logto login. Not registered in production.
 */

const SCREENS = [
  { key: "dashboard", label: "Табло" },
  { key: "detail", label: "Детайл" },
  { key: "adminOverview", label: "Админ · Преглед" },
  { key: "adminParticipants", label: "Админ · Участници" },
] as const;

type ScreenKey = (typeof SCREENS)[number]["key"];

const SAMPLE_REGS: DashboardRegItem[] = [
  {
    eventId: "e1",
    eventName: "Математика 2026",
    eventStartsAt: "2026-11-14T08:00:00+02:00",
    eventEndsAt: "2026-11-15T18:00:00+02:00",
    code: "SELIA-2026-4821",
    status: "confirmed",
    attended: false,
    categoryLabel: "Математика",
    roleLabel: "Ученик",
  },
  {
    eventId: "e2",
    eventName: "Информатика · Есен",
    eventStartsAt: "2026-10-17T09:00:00+03:00",
    eventEndsAt: "2026-10-18T18:00:00+03:00",
    code: "SELIA-2026-5140",
    status: "waitlisted",
    attended: false,
    categoryLabel: "Програмиране",
    roleLabel: "Ученик",
  },
  {
    eventId: "e3",
    eventName: "Физика 2025",
    eventStartsAt: "2025-11-08T09:00:00+02:00",
    eventEndsAt: "2025-11-09T18:00:00+02:00",
    code: "SELIA-2025-3007",
    status: "cancelled_by_participant",
    attended: false,
    categoryLabel: "Физика",
    roleLabel: "Ученик",
  },
  {
    eventId: "e4",
    eventName: "Информатика · Пролет",
    eventStartsAt: "2026-05-16T09:00:00+03:00",
    eventEndsAt: "2026-05-17T18:00:00+03:00",
    code: "SELIA-2026-2108",
    status: "confirmed",
    attended: true,
    categoryLabel: "Програмиране",
    roleLabel: "Ученик",
  },
];

const SAMPLE_OPEN: DashboardViewProps["openEvents"] = [
  {
    id: "o1",
    name: "ИТ 2026",
    slug: "it-2026",
    status: "open",
    registrationClosesAt: "2026-10-10T23:59:00+03:00",
  },
  {
    id: "o2",
    name: "Роботика · Есен",
    slug: "robotics",
    status: "open",
    registrationClosesAt: "2026-10-25T18:00:00+02:00",
  },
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

const SAMPLE_PARTICIPANTS: AdminParticipant[] = [
  {
    id: "p1",
    code: "24001",
    name: "Иван Петров",
    email: "ivan@example.com",
    phone: "+359 88 123 4567",
    category: "Математика",
    role: "Ученик",
    teacherSubject: null,
    status: "confirmed",
    attended: true,
    turnedInAt: "2026-03-15T09:00:00Z",
    cancellationReason: null,
    cancelledAt: null,
    cancelledBySubject: null,
    cancellationActorName: null,
    scoreState: "assignable",
  },
  {
    id: "p2",
    code: "24002",
    name: "Мария Георгиева",
    email: "maria@example.com",
    phone: "+359 88 234 5678",
    category: "Информатика",
    role: "Ученик",
    teacherSubject: null,
    status: "waitlisted",
    attended: false,
    turnedInAt: null,
    cancellationReason: null,
    cancelledAt: null,
    cancelledBySubject: null,
    cancellationActorName: null,
    scoreState: "unassigned",
  },
  {
    id: "p3",
    code: "24003",
    name: "Георги Димитров",
    email: "georgi@example.com",
    phone: "+359 88 345 6789",
    category: "Физика",
    role: "Ученик",
    teacherSubject: null,
    status: "confirmed",
    attended: false,
    turnedInAt: "2026-03-15T09:30:00Z",
    cancellationReason: null,
    cancelledAt: null,
    cancelledBySubject: null,
    cancellationActorName: null,
    scoreState: "assignable",
  },
  {
    id: "p4",
    code: "24004",
    name: "Елена Стоянова",
    email: "elena@example.com",
    phone: "+359 88 456 7890",
    category: "—",
    role: "Ученик",
    teacherSubject: null,
    status: "cancelled_by_admin",
    attended: false,
    turnedInAt: null,
    cancellationReason: "По искане на училището",
    cancelledAt: "2026-03-15T10:00:00Z",
    cancelledBySubject: "admin-1",
    cancellationActorName: "Администратор",
    scoreState: "no-category",
  },
];

const SAMPLE_STATS: OverviewStat[] = [
  { key: "regs", label: "Регистрации", value: 128 },
  { key: "confirmed", label: "Потвърдени", value: 97, tone: "success" },
  {
    key: "pending",
    label: "В изчакване",
    value: 6,
    tone: "warning",
    hint: "Преглед →",
  },
  { key: "checkedin", label: "Присъстващи", value: 0 },
];

const SAMPLE_CHECKLIST: ChecklistItem[] = [
  { key: "categories", label: "Настроени категории", done: true },
  { key: "scoring", label: "Зададени критерии за оценяване", done: true },
  { key: "jury", label: "Разпределено жури", done: false },
  { key: "registration", label: "Регистрацията е отворена", done: true },
];

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

const SAMPLE_ACTIVITY = [
  { code: "48213", who: "Иван Петров", what: "присъства", at: minutesAgo(2) },
  {
    code: "51907",
    who: "Нова регистрация",
    what: "Математика",
    at: minutesAgo(18),
  },
  {
    code: "30466",
    who: "Мария Георгиева",
    what: "очаква потвърждение",
    at: minutesAgo(60),
  },
];

const STAT_FILTER: Record<string, string | null> = {
  regs: null,
  confirmed: "confirmed",
  pending: "waitlisted",
  checkedin: "attended",
};
const FILTER_LABELS: Record<string, string> = {
  confirmed: "Потвърдени",
  waitlisted: "В изчакване",
  attended: "Присъстващи",
};

export function PreviewPage() {
  const now = useCurrentTime();
  const [screen, setScreen] = useState<ScreenKey>("dashboard");
  const [selPart, setSelPart] = useState<string | null>("p1");
  const [partQuery, setPartQuery] = useState("");
  const [statFilter, setStatFilter] = useState<string | null>(null);

  const shownParticipants = SAMPLE_PARTICIPANTS.filter((p) =>
    !statFilter
      ? true
      : statFilter === "attended"
        ? p.attended
        : p.status === statFilter,
  );

  return (
    <RegistrationLayout
      photoBackground={screen === "detail"}
      recitalTheme={screen === "detail"}
      dashboardTheme={screen === "dashboard"}
    >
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
          now={now}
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

      {screen === "adminOverview" && (
        <AdminOverviewView
          stats={SAMPLE_STATS}
          checklist={SAMPLE_CHECKLIST}
          activity={SAMPLE_ACTIVITY}
          onSelectStat={(key) => {
            setStatFilter(STAT_FILTER[key] ?? null);
            setScreen("adminParticipants");
          }}
          onSetup={(key) =>
            toast(
              `В приложението тук се отваря разделът за настройка „${key}“.`,
            )
          }
        />
      )}

      {screen === "adminParticipants" && (
        <AdminParticipantsView
          participants={shownParticipants}
          selectedId={selPart}
          onSelect={setSelPart}
          query={partQuery}
          onQueryChange={setPartQuery}
          filterLabel={
            statFilter ? (FILTER_LABELS[statFilter] ?? statFilter) : undefined
          }
          onClearFilter={() => setStatFilter(null)}
          showScore
          onOpenJury={() =>
            toast("В приложението тук се отваря разделът „Жури“.")
          }
        />
      )}
    </RegistrationLayout>
  );
}
