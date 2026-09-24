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
  DIET_LABELS,
  type CategoryDto,
  type PaymentInfo,
  type ParticipantProfileDto,
  type RegistrationDto,
  type SchoolDto,
  type SubcategoryDto,
  type TransportOptionGroupDto,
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
import { useMyProfile } from "@/application/me";
import { useTransportOptions } from "@/application/transportOptions";
import { useEffect, useMemo, useState } from "react";
import { useSubcategories } from "@/application/categories";
import {
  accommodationLabel,
  payerLabel,
  roleLabel,
  transactionLabel,
  TRANSPORT_LABELS,
} from "../components/accommodation/labels";
import { resolveSubcategory } from "./register/registerForm";

export function RegistrationDetailPage() {
  const { isAuthenticated, login } = useAuth();
  const params = useParams({ strict: false }) as { eventId?: string };
  const eventId = params.eventId ?? "";
  const [now, setNow] = useState<number | null>(null);
  const events = useEvents();
  const event = (events.data ?? []).find((e) => e.id === eventId);
  const reg = useMyRegistration(eventId || undefined, isAuthenticated);
  const profile = useMyProfile(isAuthenticated);

  useEffect(() => {
    const updateNow = () => setNow(Date.now());
    updateNow();
    const timer = window.setInterval(updateNow, 30_000);
    return () => window.clearInterval(timer);
  }, []);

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

  if (reg.isLoading || events.isLoading || profile.isLoading) {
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

  const cancellationAllowed = Boolean(
    now !== null &&
    event?.status === "open" &&
    (!event.registrationOpensAt ||
      now >= new Date(event.registrationOpensAt).getTime()) &&
    (!event.registrationClosesAt ||
      now <= new Date(event.registrationClosesAt).getTime()),
  );

  return (
    <RegistrationLayout>
      <DetailContent
        eventId={eventId}
        eventName={event?.name ?? "Събитие"}
        registration={reg.data}
        profile={profile.data ?? null}
        cancellationAllowed={cancellationAllowed}
      />
    </RegistrationLayout>
  );
}

function getDetailSections(
  reg: RegistrationDto,
  profile: ParticipantProfileDto | null,
  schools: SchoolDto[],
  categories: CategoryDto[],
  subcategories: SubcategoryDto[],
  transportOptions: TransportOptionGroupDto[],
): DetailSection[] {
  const sections: DetailSection[] = [];

  const meSection: DetailSection = {
    key: "me",
    title: "Участие",
    rows: [
      { label: "Роля", value: roleLabel(reg.participationRole) },
      { label: "Град", value: reg.settlement },
    ],
  };

  sections.push(meSection);

  if (reg.participationRole === "teacher")
    meSection.rows.push({
      label: "Предмет",
      value:
        typeof profile?.customData?.teacherSubject === "string"
          ? profile.customData.teacherSubject
          : "-",
    });

  if (reg.schoolId != null)
    meSection.rows.push({
      label: "Училище",
      value: schools.find((s) => s.id === reg.schoolId)?.fullName ?? "-",
    });

  if (reg.participationRole === "student")
    meSection.rows.push(
      {
        label: "Категория",
        value: categories.find((c) => c.id === reg.categoryId)?.name ?? "-",
      },
      {
        label: "Клас/Група",
        value: `${reg.grade}. клас (група: ${resolveSubcategory(reg.grade!, subcategories)?.name ?? "-"})`,
      },
    );

  meSection.rows.push({
    label: "Тениска",
    value: `${reg.tshirtSize?.toUpperCase()}, ${reg.tshirtGender === "female" ? "Женска" : "Мъжка"}`,
  });

  if (reg.participationRole === "student")
    sections.push({
      key: "chaperone",
      title: "Придружител",
      rows: [
        {
          label: "Родител",
          value: `${reg.parentName}, тел: ${reg.parentPhoneNumber}`,
        },
        {
          label: "Придружител",
          value:
            reg.guardianType === "standalone"
              ? "Ще бъда сам"
              : reg.guardianType === "parent"
                ? "Родител"
                : `${reg.guardianType === "teacher" ? "Учител, " : ""}${reg.guardianName}, тел: ${reg.guardianPhoneNumber}`,
        },
      ],
    });

  const accommodationSection: DetailSection = {
    key: "accommodation",
    title: "Настаняване",
    rows: [{ label: "Вид", value: accommodationLabel(reg.accommodationType) }],
  };

  sections.push(accommodationSection);

  if (reg.diet != null)
    accommodationSection.rows.push({
      label: "Храна",
      value: DIET_LABELS[reg.diet],
    });

  const transportSection: DetailSection = {
    key: "transport",
    title: "Транспорт",
    rows: [{ label: "Вид", value: TRANSPORT_LABELS[reg.transportationType!] }],
  };

  if (reg.transportationType !== "personal")
    for (const option of transportOptions.filter(
      (o) => o.transportationType === reg.transportationType,
    ))
      transportSection.rows.push({
        label: option.label,
        value: reg.transportationOptions?.[option.id] ?? "-",
      });

  sections.push(transportSection);

  const addPaymentSection = (label: string, paymentInfo: PaymentInfo) => {
    const paymentSection: DetailSection = {
      key: label,
      title: label,
      rows: [
        { label: "Кой ще плати", value: payerLabel(paymentInfo.payerType!) },
      ],
    };

    sections.push(paymentSection);

    if (paymentInfo.payerType === "grant" && paymentInfo.grantSource != null)
      paymentSection.rows.push({
        label: "Откъде е взета стипендията?",
        value: paymentInfo.grantSource,
      });

    if (paymentInfo.transactionType != null)
      paymentSection.rows.push({
        label: "Как ще се плати",
        value: transactionLabel(paymentInfo.transactionType),
      });

    if (paymentInfo.invoiceDetails != null)
      paymentSection.rows.push(
        {
          label: "Фактура - ЕИК",
          value: paymentInfo.invoiceDetails.eik ?? "-",
        },
        {
          label: "Фактура - Има на фирма",
          value: paymentInfo.invoiceDetails.name ?? "-",
        },
        {
          label: "Фактура - Адрес на фирма",
          value: paymentInfo.invoiceDetails.address ?? "-",
        },
        {
          label: "Фактура - МОЛ",
          value: paymentInfo.invoiceDetails.mol ?? "-",
        },
        {
          label: "Фактура - ДДС номер",
          value: paymentInfo.invoiceDetails.vat ?? "-",
        },
      );
  };

  if (reg.payment?.accommodation != null)
    addPaymentSection("Плащане за настаняването", reg.payment.accommodation);
  if (reg.payment?.transport != null)
    addPaymentSection("Плащане за транспорта", reg.payment.transport);
  if (reg.payment?.all != null)
    addPaymentSection("Плащане за настаняването и транспорта", reg.payment.all);

  return sections;
}

function DetailContent({
  eventId,
  eventName,
  registration: r,
  profile,
  cancellationAllowed,
}: {
  eventId: string;
  eventName: string;
  registration: RegistrationDto;
  profile: ParticipantProfileDto | null;
  cancellationAllowed: boolean;
}) {
  const navigate = useNavigate();

  const cancel = useCancelMyRegistration(eventId);

  // Resolve ids → names for the read-mode rows.
  const schools = useSchoolsByCity(r.settlement || undefined);
  const categories = useCategories(r.categoryId ? eventId : undefined);
  const subcategories = useSubcategories(r.categoryId ?? undefined);
  const transportOptions = useTransportOptions(eventId);

  const sections = useMemo(
    () =>
      getDetailSections(
        r,
        profile,
        schools.data ?? [],
        categories.data ?? [],
        subcategories.data ?? [],
        transportOptions.data ?? [],
      ),
    [
      r,
      profile,
      schools.data,
      categories.data,
      subcategories.data,
      transportOptions.data,
    ],
  );

  return (
    <RegistrationDetailView
      eventName={eventName}
      code={r.code}
      status={r.status}
      attended={r.attended}
      sections={sections}
      cancellationAllowed={cancellationAllowed}
      cancelling={cancel.isPending}
      onCancel={(reason) => {
        if (cancel.isPending) return;
        cancel.mutate(reason, {
          onSuccess: () => {
            toast.success("Регистрацията е отказана");
            navigate({ to: "/me" });
          },
          onError: (e: unknown) =>
            toast.error(e instanceof Error ? e.message : "Възникна грешка"),
        });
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
