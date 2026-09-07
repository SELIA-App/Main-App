import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { ArrowLeft, Inbox, LogIn } from "lucide-react";
import { toast } from "sonner";
import { useCategories, useEvents } from "@/application/events";
import {
  useCancelMyRegistration,
  useMyRegistration,
} from "@/application/registrations";
import { useSchoolsByCity } from "@/application/schools";
import {
  ACCOMMODATION_LABELS,
  BENEFACTOR_LABELS,
  DIET_LABELS,
  PARTICIPATION_ROLE_LABELS,
  TRANSPORTATION_LABELS,
  type RegistrationDto,
} from "@/core/entities";
import { RegistrationLayout } from "@/ui/components/RegistrationLayout";
import {
  RegistrationDetailView,
  type DetailSection,
} from "@/ui/pages/participant/RegistrationDetailView";
import { Button } from "@/ui/components/ui/button";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useAuth } from "@/ui/hooks/useAuth";

export function RegistrationDetailPage() {
  const { isAuthenticated, login } = useAuth();
  const params = useParams({ strict: false }) as { eventId?: string };
  const eventId = params.eventId ?? "";
  const events = useEvents();
  const event = (events.data ?? []).find((e) => e.id === eventId);
  const reg = useMyRegistration(eventId || undefined, isAuthenticated);

  if (!isAuthenticated) {
    return (
      <RegistrationLayout>
        <EmptyState
          icon={LogIn}
          title="Влезте в акаунта си"
          description="Влезте, за да видите тази регистрация."
          action={<Button onClick={() => login(`/me/${eventId}`)}>Вход</Button>}
        />
      </RegistrationLayout>
    );
  }

  if (reg.isLoading || events.isLoading) {
    return (
      <RegistrationLayout>
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      </RegistrationLayout>
    );
  }

  if (!reg.data) {
    return (
      <RegistrationLayout>
        <EmptyState
          icon={Inbox}
          title="Регистрацията не е намерена"
          description="Няма ваша регистрация за това събитие."
          action={
            <Button asChild>
              <Link to="/me">Към таблото</Link>
            </Button>
          }
        />
      </RegistrationLayout>
    );
  }

  return (
    <RegistrationLayout>
      <DetailContent
        eventId={eventId}
        eventName={event?.name ?? "Събитие"}
        registration={reg.data}
      />
    </RegistrationLayout>
  );
}

function DetailContent({
  eventId,
  eventName,
  registration: r,
}: {
  eventId: string;
  eventName: string;
  registration: RegistrationDto;
}) {
  const navigate = useNavigate();

  const cancel = useCancelMyRegistration(eventId);

  // Resolve ids → names for the read-mode rows.
  const schools = useSchoolsByCity(r.settlement || undefined);
  const categories = useCategories(r.categoryId ? eventId : undefined);
  const schoolName =
    (schools.data ?? []).find((s) => s.id === r.schoolId)?.fullName ?? null;
  const categoryName =
    (categories.data ?? []).find((c) => c.id === r.categoryId)?.name ?? null;

  const sections: DetailSection[] = [
    {
      key: "participant",
      title: "Участник",
      rows: [
        { label: "Роля", value: PARTICIPATION_ROLE_LABELS[r.participationRole] },
        { label: "Град", value: r.settlement },
        { label: "Училище", value: schoolName ?? (r.schoolId ? "—" : null) },
        { label: "Категория", value: categoryName ?? (r.categoryId ? "—" : null) },
        { label: "Клас", value: r.grade != null ? String(r.grade) : null },
      ],
    },
    {
      key: "logistics",
      title: "Логистика",
      rows: [
        { label: "Тениска", value: r.tshirtSize?.toUpperCase() ?? null },
        {
          label: "Настаняване",
          value: r.accommodationType
            ? ACCOMMODATION_LABELS[r.accommodationType]
            : null,
        },
        {
          label: "Транспорт",
          value: r.transportationType
            ? TRANSPORTATION_LABELS[r.transportationType]
            : null,
        },
        { label: "Детайли за транспорта", value: r.transportationDetails },
        { label: "Хранене", value: r.diet ? DIET_LABELS[r.diet] : null },
      ],
    },
  ];

  return (
    <RegistrationDetailView
      eventName={eventName}
      code={r.code}
      status={r.status}
      attended={r.attended}
      sections={sections}
      onCancel={() => {
        if (window.confirm("Да откажем ли регистрацията?")) {
          cancel.mutate(undefined, {
            onSuccess: () => {
              toast.success("Регистрацията е отказана");
              navigate({ to: "/me" });
            },
            onError: (e: unknown) =>
              toast.error(e instanceof Error ? e.message : "Възникна грешка"),
          });
        }
      }}
      back={
        <Link
          to="/me"
          className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Обратно към таблото
        </Link>
      }
    />
  );
}
