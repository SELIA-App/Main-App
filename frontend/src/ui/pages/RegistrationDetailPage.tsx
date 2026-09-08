import { useState } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { ArrowLeft, Inbox, LogIn } from "lucide-react";
import { toast } from "sonner";
import { useSubcategories } from "@/application/categories";
import { useCategories, useEvents } from "@/application/events";
import {
  useCancelMyRegistration,
  useMyRegistration,
  useUpdateMyRegistration,
} from "@/application/registrations";
import { useSchoolCities, useSchoolsByCity } from "@/application/schools";
import { useTransportOptions } from "@/application/transportOptions";
import {
  ACCOMMODATION_LABELS,
  BENEFACTOR_LABELS,
  DIET_LABELS,
  PARTICIPATION_ROLE_LABELS,
  TRANSPORTATION_LABELS,
  type RegistrationDto,
} from "@/core/entities";
import { RegistrationLayout } from "@/ui/components/RegistrationLayout";
import { BillingFields } from "@/ui/components/registration/fields/BillingFields";
import { LogisticsFields } from "@/ui/components/registration/fields/LogisticsFields";
import { ProfileFields } from "@/ui/components/registration/fields/ProfileFields";
import {
  buildPayload,
  needsPayment,
  PAYMENT_STEP_LABEL,
  toValues,
  type Values,
} from "@/ui/components/registration/registrationForm";
import {
  RegistrationDetailView,
  type DetailSection,
} from "@/ui/pages/participant/RegistrationDetailView";
import { Button } from "@/ui/components/ui/button";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { Form } from "@/ui/components/ui/form";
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
  const [editingSection, setEditingSection] = useState<string | null>(null);

  const form = useForm<Values>({ defaultValues: toValues(r) });
  const update = useUpdateMyRegistration(eventId);
  const cancel = useCancelMyRegistration(eventId);
  const cities = useSchoolCities();
  const categoryId = form.watch("categoryId");
  const role = form.watch("participationRole");
  const subcategories = useSubcategories(
    role === "student" ? categoryId || undefined : undefined,
  );

  // Resolve ids → names for the read-mode rows.
  const schools = useSchoolsByCity(r.settlement || undefined);
  const categories = useCategories(r.categoryId ? eventId : undefined);
  const transportOptions = useTransportOptions(eventId);
  // One row per stored answer, labelled by its (current) question. A question
  // the admin has since removed still shows its answer, by raw id-less value.
  const transportOptionRows = Object.entries(r.transportationOptions ?? {}).map(
    ([groupId, answer]) => ({
      label:
        (transportOptions.data ?? []).find((g) => g.id === groupId)?.label ??
        "Транспорт — избор",
      value: answer,
    }),
  );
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
        ...transportOptionRows,
        { label: "Детайли за транспорта", value: r.transportationDetails },
        { label: "Хранене", value: r.diet ? DIET_LABELS[r.diet] : null },
      ],
    },
  ];

  // Nothing is owed on an own-accommodation registration, so it carries no
  // payment section at all (mirrors the wizard skipping the payment step).
  if (needsPayment(r.accommodationType ?? "")) {
    sections.push({
      key: "billing",
      title: PAYMENT_STEP_LABEL,
      rows: [
        {
          label: "Кой плаща",
          value: r.benefactorType ? BENEFACTOR_LABELS[r.benefactorType] : null,
        },
        { label: "ЕИК", value: r.benefactorEik },
        { label: "Фирма", value: r.benefactorCompanyName },
      ],
    });
  }

  function save() {
    const payload = buildPayload(
      form.getValues(),
      cities.data ?? [],
      subcategories.data ?? [],
      transportOptions.data ?? [],
    );
    update.mutate(payload, {
      onSuccess: () => {
        toast.success("Регистрацията е обновена");
        setEditingSection(null);
      },
      onError: (e: unknown) =>
        toast.error(e instanceof Error ? e.message : "Възникна грешка"),
    });
  }

  function cancelEdit() {
    form.reset(toValues(r));
    setEditingSection(null);
  }

  function renderEdit(key: string) {
    return (
      <Form {...form}>
        <form onSubmit={form.handleSubmit(save)} className="space-y-6">
          {key === "participant" && (
            <ProfileFields form={form} eventId={eventId} />
          )}
          {key === "logistics" && (
            <LogisticsFields form={form} eventId={eventId} />
          )}
          {key === "billing" && <BillingFields form={form} />}
          <div className="flex items-center gap-2 border-t pt-4">
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? "Запазване…" : "Запази"}
            </Button>
            <Button type="button" variant="outline" onClick={cancelEdit}>
              Отказ
            </Button>
          </div>
        </form>
      </Form>
    );
  }

  return (
    <RegistrationDetailView
      eventName={eventName}
      code={r.code}
      status={r.status}
      attended={r.attended}
      sections={sections}
      editingKey={editingSection}
      onEditSection={setEditingSection}
      renderEdit={renderEdit}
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
