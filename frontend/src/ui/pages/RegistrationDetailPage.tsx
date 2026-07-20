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
import {
  ACCOMMODATION_LABELS,
  BENEFACTOR_LABELS,
  DIET_LABELS,
  PARTICIPATION_ROLE_LABELS,
  REGISTRATION_STATUS_LABELS,
  TRANSPORTATION_LABELS,
  type RegistrationDto,
} from "@/core/entities";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { RegistrationLayout } from "@/ui/components/RegistrationLayout";
import { BillingFields } from "@/ui/components/registration/fields/BillingFields";
import { LogisticsFields } from "@/ui/components/registration/fields/LogisticsFields";
import { ProfileFields } from "@/ui/components/registration/fields/ProfileFields";
import {
  buildPayload,
  toValues,
  type Values,
} from "@/ui/components/registration/registrationForm";
import { registrationStatusBadgeVariant } from "@/ui/components/registration/statusBadge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/ui/components/ui/alert-dialog";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { Form } from "@/ui/components/ui/form";
import { SectionCard } from "@/ui/components/ui/section-card";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useAuth } from "@/ui/hooks/useAuth";

export function RegistrationDetailPage() {
  const { isAuthenticated, login } = useAuth();
  const params = useParams({ strict: false }) as { eventId?: string };
  const eventId = params.eventId ?? "";
  const events = useEvents();
  const event = (events.data ?? []).find((e) => e.id === eventId);
  const reg = useMyRegistration(eventId || undefined, isAuthenticated);
  const [editing, setEditing] = useState(false);

  if (!isAuthenticated) {
    return (
      <RegistrationLayout>
        <EmptyState
          icon={LogIn}
          title="Влезте в акаунта си"
          description="Влезте, за да видите тази регистрация."
          action={
            <Button onClick={() => login(`/me/${eventId}`)}>Вход</Button>
          }
        />
      </RegistrationLayout>
    );
  }

  if (reg.isLoading || events.isLoading) {
    return (
      <RegistrationLayout>
        <div className="space-y-4">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-64 w-full" />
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

  const r = reg.data;

  return (
    <RegistrationLayout>
      <Link
        to="/me"
        className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Обратно към таблото
      </Link>

      <PageHeader
        eyebrow="Регистрация"
        title={event?.name ?? "Събитие"}
        actions={
          <Badge variant={registrationStatusBadgeVariant(r.status)}>
            {REGISTRATION_STATUS_LABELS[r.status]}
          </Badge>
        }
      />

      <div className="mb-6 flex items-center gap-3 rounded-xl border bg-card px-5 py-4">
        <span className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          Референтен №
        </span>
        <span className="text-lg font-black tracking-wide">{r.code}</span>
      </div>

      {editing ? (
        <EditForm
          eventId={eventId}
          registration={r}
          onDone={() => setEditing(false)}
        />
      ) : (
        <DetailView
          eventId={eventId}
          registration={r}
          onEdit={() => setEditing(true)}
        />
      )}
    </RegistrationLayout>
  );
}

function DetailView({
  eventId,
  registration: r,
  onEdit,
}: {
  eventId: string;
  registration: RegistrationDto;
  onEdit: () => void;
}) {
  const navigate = useNavigate();
  const cancelMine = useCancelMyRegistration(eventId);
  const schools = useSchoolsByCity(r.settlement || undefined);
  const categories = useCategories(r.categoryId ? eventId : undefined);

  const schoolName =
    (schools.data ?? []).find((s) => s.id === r.schoolId)?.fullName ?? null;
  const categoryName =
    (categories.data ?? []).find((c) => c.id === r.categoryId)?.name ?? null;

  const rows: { label: string; value: string | null }[] = [
    { label: "Роля", value: PARTICIPATION_ROLE_LABELS[r.participationRole] },
    { label: "Град", value: r.settlement },
    { label: "Училище", value: schoolName ?? (r.schoolId ? "—" : null) },
    { label: "Категория", value: categoryName ?? (r.categoryId ? "—" : null) },
    { label: "Клас", value: r.grade != null ? String(r.grade) : null },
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
    {
      label: "Кой плаща",
      value: r.benefactorType ? BENEFACTOR_LABELS[r.benefactorType] : null,
    },
    { label: "ЕИК", value: r.benefactorEik },
    { label: "Фирма", value: r.benefactorCompanyName },
  ];

  return (
    <div className="space-y-5">
      <SectionCard title="Данни за регистрацията">
        <dl className="divide-y">
          {rows
            .filter((row) => row.value)
            .map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-6 py-3 first:pt-0 last:pb-0"
              >
                <dt className="text-sm text-muted-foreground">{row.label}</dt>
                <dd className="text-right font-medium">{row.value}</dd>
              </div>
            ))}
        </dl>
      </SectionCard>

      <div className="flex flex-wrap gap-2">
        <Button onClick={onEdit}>Редактиране</Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" disabled={cancelMine.isPending}>
              {cancelMine.isPending ? "Отказване…" : "Откажи регистрацията"}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Да откажем ли регистрацията?</AlertDialogTitle>
              <AlertDialogDescription>
                Това действие ще откаже участието ви в събитието.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Назад</AlertDialogCancel>
              <AlertDialogAction
                onClick={() =>
                  cancelMine.mutate(undefined, {
                    onSuccess: () => {
                      toast.success("Регистрацията е отказана");
                      navigate({ to: "/me" });
                    },
                    onError: (e: unknown) =>
                      toast.error(
                        e instanceof Error ? e.message : "Възникна грешка",
                      ),
                  })
                }
              >
                Откажи регистрацията
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

function EditForm({
  eventId,
  registration,
  onDone,
}: {
  eventId: string;
  registration: RegistrationDto;
  onDone: () => void;
}) {
  const form = useForm<Values>({ defaultValues: toValues(registration) });
  const updateMine = useUpdateMyRegistration(eventId);
  const cities = useSchoolCities();
  const categoryId = form.watch("categoryId");
  const role = form.watch("participationRole");
  const subcategories = useSubcategories(
    role === "student" ? categoryId || undefined : undefined,
  );

  function save(values: Values) {
    const payload = buildPayload(
      values,
      cities.data ?? [],
      subcategories.data ?? [],
    );
    updateMine.mutate(payload, {
      onSuccess: () => {
        toast.success("Регистрацията е обновена");
        onDone();
      },
      onError: (e: unknown) =>
        toast.error(e instanceof Error ? e.message : "Възникна грешка"),
    });
  }

  return (
    <div className="rounded-xl border bg-card p-6">
      <div className="mb-5 text-xs font-extrabold uppercase tracking-[0.06em] text-primary">
        Редактиране на данните
      </div>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(save)} className="space-y-8">
          <ProfileFields form={form} eventId={eventId} />
          <LogisticsFields form={form} />
          <BillingFields form={form} />
          <div className="flex items-center gap-2 border-t pt-4">
            <Button type="submit" disabled={updateMine.isPending}>
              {updateMine.isPending ? "Запазване…" : "Запази промените"}
            </Button>
            <Button type="button" variant="outline" onClick={onDone}>
              Отказ
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
