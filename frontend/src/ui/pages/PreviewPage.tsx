import { RegistrationLayout } from "@/ui/components/RegistrationLayout";
import {
  DashboardView,
  type DashboardRegItem,
} from "@/ui/pages/participant/DashboardView";
import type { EventStatus } from "@/core/entities";

/**
 * Dev-only showcase of redesigned authenticated screens, rendered with sample
 * data so the layouts can be reviewed without a Logto login. Not registered in
 * production builds.
 */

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

const SAMPLE_OPEN: { id: string; name: string; slug: string; status: EventStatus }[] =
  [
    { id: "o1", name: "IT 2026", slug: "it-2026", status: "open" },
    { id: "o2", name: "Роботика · Есен", slug: "robotics", status: "open" },
  ];

export function PreviewPage() {
  return (
    <RegistrationLayout wide>
      <DashboardView
        name="Митьо"
        registrations={SAMPLE_REGS}
        openEvents={SAMPLE_OPEN}
      />
    </RegistrationLayout>
  );
}
