import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, CalendarDays, Inbox, LogIn, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useCategories } from '@/application/events';
import { useCancelMyRegistration, useMyRegistration } from '@/application/registrations';
import { useSchoolsByCity } from '@/application/schools';
import {
  DIET_LABELS,
  TRANSPORT_ROUTE_LABELS,
  type CategoryDto,
  type PaymentInfo,
  type ParticipantProfileDto,
  type RegistrationWithAttendanceDto,
  type SchoolDto,
  type SubcategoryDto,
  type TransportOptionGroupDto
} from '@/core/entities';
import { RegistrationLayout } from '@/ui/components/RegistrationLayout';
import { RegistrationDetailView, type DetailSection } from '@/ui/pages/participant/RegistrationDetailView';
import { Button } from '@/ui/components/ui/button';
import { EmptyState } from '@/ui/components/ui/empty-state';
import { Skeleton } from '@/ui/components/ui/skeleton';
import { useAuth } from '@/ui/hooks/useAuth';
import { useMyProfile } from '@/application/me';
import { useTransportOptions } from '@/application/transportOptions';
import { useMemo } from 'react';
import { useSubcategories } from '@/application/categories';
import { accommodationLabel, payerLabel, roleLabel, transactionLabel } from '../components/accommodation/labels';
import { resolveSubcategory } from './register/registerForm';
import { usePortalEvent } from './participant/usePortalEvent';

export function RegistrationDetailPage() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const { eventSlug, event: eventQuery } = usePortalEvent(isAuthenticated);
  const event = eventQuery.data ?? null;
  const reg = useMyRegistration(event?.id, isAuthenticated);
  const profile = useMyProfile(isAuthenticated);

  if (isAuthLoading || (isAuthenticated && (eventQuery.isLoading || reg.isLoading || profile.isLoading))) {
    return (
      <RegistrationLayout photoBackground recitalTheme>
        <div className='space-y-4'>
          <Skeleton className='h-32 w-full' />
          <Skeleton className='h-48 w-full' />
        </div>
      </RegistrationLayout>
    );
  }

  if (!isAuthenticated) {
    return (
      <RegistrationLayout photoBackground recitalTheme>
        <EmptyState
          icon={LogIn}
          title='Влезте в акаунта си'
          description='Влезте, за да видите тази регистрация.'
          action={<Button onClick={() => login(`/me/${eventSlug}`)}>Вход</Button>}
        />
      </RegistrationLayout>
    );
  }

  if (eventQuery.isError || reg.isError || profile.isError) {
    return (
      <RegistrationLayout photoBackground recitalTheme>
        <EmptyState
          icon={RefreshCw}
          title='Не успяхме да заредим регистрацията'
          description='Данните не са налични в момента. Опитайте отново.'
          action={
            <Button onClick={() => void Promise.all([eventQuery.refetch(), reg.refetch(), profile.refetch()])}>
              Опитай отново
            </Button>
          }
        />
      </RegistrationLayout>
    );
  }

  if (!event || !reg.data) {
    return (
      <RegistrationLayout photoBackground recitalTheme>
        <EmptyState
          icon={Inbox}
          title='Регистрацията не е намерена'
          description='Няма ваша регистрация за това събитие.'
          action={
            <Button asChild>
              <Link to='/me'>Към таблото</Link>
            </Button>
          }
        />
      </RegistrationLayout>
    );
  }

  const cancellationAllowed = event.registrationClosesAt
    ? new Date(event.registrationClosesAt) > new Date()
    : true;

  return (
    <RegistrationLayout photoBackground recitalTheme>
      <DetailContent
        eventId={event.id}
        eventSlug={event.slug}
        eventName={event.name}
        registration={reg.data}
        profile={profile.data ?? null}
        cancellationAllowed={cancellationAllowed}
        // The Schedule page says „предстои“ until the programme is announced.
        hasSchedule={!reg.data.status.startsWith('cancelled')}
      />
    </RegistrationLayout>
  );
}

function getDetailSections(
  reg: RegistrationWithAttendanceDto,
  profile: ParticipantProfileDto | null,
  schools: SchoolDto[],
  categories: CategoryDto[],
  subcategories: SubcategoryDto[],
  transportOptions: TransportOptionGroupDto[]
): DetailSection[] {
  const sections: DetailSection[] = [];

  const meSection: DetailSection = {
    key: 'me',
    title: 'Участие',
    rows: [
      { label: 'Роля', value: roleLabel(reg.participationRole) },
      { label: 'Град', value: reg.settlement }
    ]
  };

  sections.push(meSection);

  if (reg.participationRole === 'teacher')
    meSection.rows.push({
      label: 'Предмет',
      value:
        typeof profile?.customData?.teacherSubject === 'string'
          ? profile.customData.teacherSubject
          : '-'
    });

  if (reg.schoolId != null)
    meSection.rows.push({
      label: "Училище",
      value: schools.find(s => s.id === reg.schoolId)?.fullName ?? '-'
    });

  if (reg.participationRole === 'student')
    meSection.rows.push(
      {
        label: "Категория",
        value: categories.find(c => c.id === reg.categoryId)?.name ?? '-'
      },
      {
        label: 'Клас/Група',
        value: `${reg.grade}. клас (група: ${resolveSubcategory(reg.grade!, subcategories)?.name ?? '-'})`
      }
    );

  // Added on site by staff; read-only here, for every role.
  if (reg.additionalCategories?.length)
    meSection.rows.push({
      label: 'Допълнителни категории',
      value: reg.additionalCategories.map(c => c.name).join(', ')
    });

  meSection.rows.push({
    label: 'Тениска',
    value: `${reg.tshirtSize?.toUpperCase()}, ${reg.tshirtGender === 'female' ? 'Женска' : 'Мъжка'}`
  });

  if (reg.participationRole === 'student')
    sections.push({
      key: 'parent',
      title: 'Родител',
      rows: [
        { label: 'Име', value: reg.parentName ?? null },
        { label: 'Телефон', value: reg.parentPhoneNumber ?? null }
      ]
    }, {
      key: 'chaperone',
      title: 'Придружител',
      rows: [
        {
          label: 'Придружител',
          value: reg.guardianType === 'standalone' ? 'Ще бъда сам'
               : reg.guardianType === 'parent' ? 'Родител'
               : `${reg.guardianType === 'teacher' ? 'Учител, ' : ''}${reg.guardianName}, тел: ${reg.guardianPhoneNumber}`
        }
      ]
    });

  const accommodationSection: DetailSection = {
    key: 'accommodation',
    title: 'Настаняване',
    rows: [
      { label: 'Вид', value: accommodationLabel(reg.accommodationType) }
    ]
  };
  
  sections.push(accommodationSection);

  if (reg.diet != null)
    accommodationSection.rows.push({ label: 'Храна', value: DIET_LABELS[reg.diet] });

  const transportSection: DetailSection = {
    key: 'transport',
    title: 'Транспорт',
    rows: [
      {
        label: 'Вид',
        value: reg.transportationType == null ? 'Не е посочен'
          : reg.transportationType === 'personal' ? 'Собствен' : 'Организиран'
      }
    ]
  };

  if (reg.transportationType != null && reg.transportationType !== 'personal') {
    transportSection.rows.push({
      label: 'Град на тръгване',
      value: TRANSPORT_ROUTE_LABELS[reg.transportationType]
    });

    const routeOptions = transportOptions
      .filter(option => option.transportationType === reg.transportationType)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    for (const option of routeOptions) {
      const answer = reg.transportationOptions?.[option.id];
      if (answer?.trim()) {
        transportSection.rows.push({ label: option.label, value: answer });
      }
    }
  }
  
  sections.push(transportSection);

  const addPaymentSection = (label: string, paymentInfo: PaymentInfo) => {
    const paymentSection: DetailSection = { key: label, title: label, rows: [
      { label: 'Кой ще плати', value: payerLabel(paymentInfo.payerType!) }
    ] };

    sections.push(paymentSection);

    if (paymentInfo.payerType === 'grant' && paymentInfo.grantSource != null)
      paymentSection.rows.push({
        label: 'Откъде е взета стипендията?',
        value: paymentInfo.grantSource
      });

    if (paymentInfo.transactionType != null)
      paymentSection.rows.push({
        label: 'Как ще се плати',
        value: transactionLabel(paymentInfo.transactionType)
      });

    if (paymentInfo.invoiceDetails != null)
      paymentSection.rows.push(
        { label: 'Фактура - ЕИК', value: paymentInfo.invoiceDetails.eik ?? '-' },
        { label: 'Фактура - Има на фирма', value: paymentInfo.invoiceDetails.name ?? '-' },
        { label: 'Фактура - Адрес на фирма', value: paymentInfo.invoiceDetails.address ?? '-' },
        { label: 'Фактура - МОЛ', value: paymentInfo.invoiceDetails.mol ?? '-' },
        { label: 'Фактура - ДДС номер', value: paymentInfo.invoiceDetails.vat ?? '-' }
      );
  };

  if (reg.payment?.accommodation != null) addPaymentSection('Плащане за настаняването', reg.payment.accommodation);
  if (reg.payment?.transport != null) addPaymentSection('Плащане за транспорта', reg.payment.transport);
  if (reg.payment?.all != null) addPaymentSection('Плащане за настаняването и транспорта', reg.payment.all);

  return sections;
}

function DetailContent({
  eventId,
  eventSlug,
  eventName,
  registration: r,
  profile,
  cancellationAllowed,
  hasSchedule,
}: {
  eventId: string;
  eventSlug: string;
  eventName: string;
  registration: RegistrationWithAttendanceDto;
  profile: ParticipantProfileDto | null;
  cancellationAllowed: boolean;
  hasSchedule: boolean;
}) {
  const navigate = useNavigate();

  const cancel = useCancelMyRegistration(eventId);

  // Resolve ids → names for the read-mode rows.
  // includeId: the participant's school may have been closed since they registered.
  const schools = useSchoolsByCity(r.settlement || undefined, r.schoolId);
  const categories = useCategories(r.categoryId ? eventId : undefined);
  const subcategories = useSubcategories(r.categoryId ?? undefined);
  const transportOptions = useTransportOptions(eventId);

  const sections = useMemo(() => getDetailSections(
    r,
    profile,
    schools.data ?? [],
    categories.data ?? [],
    subcategories.data ?? [],
    transportOptions.data ?? []
  ), [
    r,
    profile,
    schools.data,
    categories.data,
    subcategories.data,
    transportOptions.data
  ]);

  return (
    <RegistrationDetailView
      eventName={eventName}
      code={r.code}
      status={r.status}
      attended={r.attended}
      sections={sections}
      cancellationAllowed={cancellationAllowed}
      scheduleLink={
        hasSchedule ? (
          <Button asChild className='min-h-11 w-full sm:w-auto'>
            <Link to='/me/$eventSlug/schedule' params={{ eventSlug }}>
              <CalendarDays className='size-4' /> Програма
            </Link>
          </Button>
        ) : undefined
      }
      cancelling={cancel.isPending}
      onCancel={(reason) => {
        if (cancel.isPending) return;
        cancel.mutate(reason, {
          onSuccess: () => {
            toast.success("Регистрацията е отказана");
            navigate({ to: "/me" });
          },
          onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Възникна грешка")
        });
      }}
      back={
        <Link
          to='/me'
          className='inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground'>
          <ArrowLeft className='size-4' /> Обратно към таблото
        </Link>
      }
    />
  );
}
