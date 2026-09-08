import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useCategories, useEvents } from '@/application/events';
import { useMyRegistration, useMyRegistrations, useRegisterForEvent } from '@/application/registrations';
import {
  EVENT_STATUS_STYLES,
  REGISTRATION_STATUS_LABELS,
  type RegistrationForm,
  type SchoolCityDto,
  type SubcategoryDto,
  type TransportOptionGroupDto
} from '@/core/entities';
import { useAuth } from '../hooks/useAuth';
import { PageHeader } from '../components/admin/PageHeader';
import { RegistrationLayout } from '../components/RegistrationLayout';
import { registrationStatusBadgeVariant } from '../components/registration/statusBadge';
import { Stepper } from '../components/registration/Stepper';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Form } from '../components/ui/form';
import {
  getRegistrationFormFields,
  resolveSubcategory,
  transportGroupsFor,
  transportRouteFor,
  type RegistrationFormStep,
  type RegistrationFormValue
} from './register/registerForm';
import { FormFromField } from '@/lib/form';
import { useForm, useWatch } from 'react-hook-form';
import { useSchoolCities, useSchoolsByCity } from '@/application/schools';
import { useSubcategories } from '@/application/categories';
import { useTransportOptions } from '@/application/transportOptions';
import { toast } from 'sonner';
import { ChevronRight } from 'lucide-react';

/** Event id or slug passed as `?event=` — deep links land pre-selected. */
function eventParamFromUrl(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('event') ?? '';
}

export function RegisterPage() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const navigate = useNavigate();
  const events = useEvents();
  const [eventId, setEventId] = useState('');
  const myReg = useMyRegistration(eventId || undefined, isAuthenticated);
  const myRegs = useMyRegistrations(isAuthenticated);
  const regByEvent = new Map(myRegs.data.map(({ event, registration }) => [event.id, registration]));

  useEffect(() => {
    if (isAuthLoading || isAuthenticated) return;
    login();
  }, [isAuthLoading, isAuthenticated]);

  // Pre-select from `?event=<id|slug>` once events resolve (matches either).
  useEffect(() => {
    if (eventId) return;
    const param = eventParamFromUrl();
    if (!param) return;
    const match = (events.data ?? []).find(ev => ev.id === param || ev.slug === param);
    if (match) setEventId(match.id);
  }, [eventId, events.data]);

  // Already registered for the chosen event → view/edit it on the detail page.
  const existing = isAuthenticated ? (myReg.data ?? null) : null;
  useEffect(() => {
    if (eventId && existing) {
      navigate({ to: '/me/$eventId', params: { eventId }, replace: true });
    }
  }, [eventId, existing, navigate]);

  const selectedEvent = (events.data ?? []).find(ev => ev.id === eventId);
  const showWizard = eventId && !existing;

  return (
    <RegistrationLayout>
      <div className='space-y-6'>
        <PageHeader
          eyebrow='Нова регистрация'
          title='Регистрация за събитие'
          description='Изберете събитие и попълнете стъпките. Можете да се върнете назад без да губите въведеното.'
        />

        {!eventId ? (
          <div className='overflow-hidden rounded-xl border bg-card'>
            {(events.data ?? []).length === 0 ? (
              <p className='p-6 text-sm text-muted-foreground'>
                {events.isLoading ? 'Зареждане…' : 'Няма отворени събития.'}
              </p>
            ) : (
              // Events you can still register for come first; ones you're
              // already registered for sink to the bottom, clearly marked.
              [...(events.data ?? [])]
                .sort((a, b) => Number(regByEvent.has(a.id)) - Number(regByEvent.has(b.id)))
                .map(ev => {
                  const reg = regByEvent.get(ev.id);
                  return (
                    <button
                      key={ev.id}
                      type='button'
                      onClick={() =>
                        reg
                          ? navigate({
                              to: '/me/$eventId',
                              params: { eventId: ev.id }
                            })
                          : setEventId(ev.id)
                      }
                      className='flex w-full items-center gap-4 border-b p-5 text-left transition-colors last:border-b-0 hover:bg-accent'>
                      <div className='min-w-0 flex-1'>
                        <div className='text-lg font-bold'>{ev.name}</div>
                        {reg ? (
                          <div className='mt-0.5 text-sm text-muted-foreground'>
                            Вече сте записан(а) — вижте регистрацията
                          </div>
                        ) : null}
                      </div>
                      {reg ? (
                        <Badge variant={registrationStatusBadgeVariant(reg.status)}>
                          {REGISTRATION_STATUS_LABELS[reg.status]}
                        </Badge>
                      ) : (
                        <Badge className={EVENT_STATUS_STYLES[ev.status]}>{ev.status}</Badge>
                      )}
                      <ChevronRight className='size-5 shrink-0 text-muted-foreground' />
                    </button>
                  );
                })
            )}
          </div>
        ) : showWizard ? (
          <RegistrationWizard
            key={eventId}
            eventId={eventId}
            eventName={selectedEvent?.name ?? 'Събитие'}
            onChangeEvent={() => setEventId('')}
          />
        ) : null}
      </div>
    </RegistrationLayout>
  );
}

const draftKey = (eventId: string) => `selia:reg-draft:${eventId}`;

export function loadDraft(eventId: string): RegistrationFormValue | null {
  try {
    const raw = localStorage.getItem(draftKey(eventId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveDraft(eventId: string, values: RegistrationFormValue): void {
  try {
    localStorage.setItem(draftKey(eventId), JSON.stringify(values));
  } catch {}
}

export function clearDraft(eventId: string): void {
  try {
    localStorage.removeItem(draftKey(eventId));
  } catch {}
}

export function buildPayload(
  v: RegistrationFormValue,
  cities: SchoolCityDto[],
  subcategories: SubcategoryDto[],
  transportOptions: TransportOptionGroupDto[] = []
): RegistrationForm {
  const organized = v.transport.type === 'organized' && v.transport.location != null;
  // Only answers to the chosen route's questions go out — a draft may still
  // hold answers from a route the participant switched away from.
  const transportationOptions = organized
    ? Object.fromEntries(
        transportGroupsFor(transportOptions, v.transport.location)
          .map(group => [group.id, v.transport.options?.[group.id]] as const)
          .filter((entry): entry is readonly [string, string] => !!entry[1])
      )
    : null;
  const hasInvoiceDetails =
    (v.accomodation.type !== 'standalone' || v.transport.type !== 'standalone') &&
    v.payment.payerType !== 'self' &&
    !(v.payment.payerType === 'school' && v.me.role === 'student');

  return {
    participationRole: v.me.role! === 'principal' ? 'director' : v.me.role!,
    categoryId: v.me.category!,
    subcategoryId: resolveSubcategory(Number(v.me.grade!), subcategories)?.id,
    grade: Number(v.me.grade!),
    schoolId: v.me.school!,
    region: cities.find(c => c.settlement === v.me.city)?.region,
    settlement: v.me.city,
    diet: v.accomodation.food === 'herbivore' ? 'vegetarian' : v.accomodation.food,
    tshirtSize: v.me.shirt.size,
    transportationType: organized ? transportRouteFor(v.transport.location!) : 'personal',
    transportationDetails: null,
    transportationOptions,
    accommodationType: v.accomodation.type === 'standalone' ? 'personal' : 'organized',
    guardianSubject: `${v.chaperone.type} ${v.chaperone.name ?? ''} ${v.chaperone.phoneNumber ?? ''}`,
    benefactorType:
      v.payment.payerType === 'self'
        ? 'personal'
        : v.payment.payerType === 'company'
          ? 'organization'
          : 'school',
    benefactorEik: hasInvoiceDetails ? v.payment.invoiceDetails?.id : null,
    benefactorCompanyName: hasInvoiceDetails ? v.payment.invoiceDetails?.name : null,
    benefactorDetails: hasInvoiceDetails
      ? `${v.payment.invoiceDetails?.address ?? ''} ${v.payment.invoiceDetails?.acountablePerson ?? ''} ${v.payment.invoiceDetails?.vat ?? ''}`
      : null
  };
}

function RegistrationWizard({
  eventId,
  eventName,
  onChangeEvent
}: {
  eventId: string;
  eventName: string;
  onChangeEvent: () => void;
}) {
  const navigate = useNavigate();

  const [step, setStep] = useState<RegistrationFormStep>('me');

  const formInitialValue = useMemo(
    (): RegistrationFormValue =>
      loadDraft(eventId) ?? {
        me: { shirt: {} },
        chaperone: {},
        accomodation: {},
        transport: {},
        payment: { invoiceDetails: {} }
      },
    [eventId]
  );

  const form = useForm({ defaultValues: formInitialValue, mode: 'onChange', reValidateMode: 'onChange' });
  const value = useWatch({ control: form.control }) as RegistrationFormValue;

  const register = useRegisterForEvent(eventId);

  const cities = useSchoolCities();
  const schools = useSchoolsByCity(value.me?.city);
  const categories = useCategories(eventId);
  const subcategories = useSubcategories(value.me?.category);
  const transportOptions = useTransportOptions(eventId);

  const { fields, stepLabels, steps, stepIndex } = useMemo(() => {
    const fields = getRegistrationFormFields(
      value,
      cities,
      schools,
      categories,
      subcategories,
      transportOptions.data ?? []
    );

    const stepLabels = fields.filter(field => !field.hidden).map(field => field.label ?? field.name);
    const steps = fields.filter(field => !field.hidden).map(field => field.name);
    const stepIndex = steps.indexOf(step);

    return { fields, stepLabels, steps, stepIndex };
  }, [value, cities, schools, categories, subcategories, transportOptions.data, step]);

  useEffect(() => {
    if (steps.includes(step)) return;
    setStep(steps[0]);
  }, [step, steps.join('|')]);

  useEffect(() => {
    const sub = form.watch(values => saveDraft(eventId, values as RegistrationFormValue));
    return () => sub.unsubscribe();
  }, [eventId, form]);

  async function next() {
    const nextStep = steps[stepIndex + 1];
    const ok = await form.trigger([step]);
    if (!ok) return;

    if (nextStep != null) setStep(nextStep);
    else submit();
  }

  function submit() {
    const payload = buildPayload(
      value,
      cities.data ?? [],
      subcategories.data ?? [],
      transportOptions.data ?? []
    );
    register.mutate(payload, {
      onSuccess: () => {
        clearDraft(eventId);
        toast.success('Успешна регистрация');
        navigate({ to: '/me/$eventId', params: { eventId } });
      },
      onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Възникна грешка')
    });
  }

  return (
    <div className='overflow-hidden rounded-xl border bg-card'>
      <div className='flex flex-col sm:flex-row'>
        <aside className='border-b p-6 sm:w-64 sm:shrink-0 sm:border-b-0 sm:border-r'>
          <div className='mb-5 border-b pb-5'>
            <div className='text-xs font-extrabold uppercase tracking-[0.06em] text-muted-foreground'>
              Събитие
            </div>
            <div className='mt-1 font-bold leading-tight'>{eventName}</div>
            <button
              type='button'
              onClick={onChangeEvent}
              className='mt-2 text-sm font-semibold text-primary hover:underline'>
              Смени събитие
            </button>
          </div>
          <Stepper orientation='vertical' current={stepIndex} steps={stepLabels} />
        </aside>

        <section className='min-w-0 flex-1 p-6'>
          <Form {...form}>
            <form className='space-y-6'>
              <div className='text-xs font-extrabold uppercase tracking-[0.06em] text-primary'>
                Стъпка {stepIndex + 1} от {steps.length}
              </div>

              <FormFromField
                key={step}
                field={fields.find(field => field.name === step) as any}
                form={form}
                displayGroupLabel={false}
              />

              <div className='flex items-center justify-between border-t pt-4'>
                <Button
                  type='button'
                  variant='ghost'
                  onClick={() => setStep(steps[Math.max(0, stepIndex - 1)])}
                  disabled={stepIndex === 0}>
                  Назад
                </Button>
                <Button type='button' onClick={next} disabled={register.isPending}>
                  {stepIndex < steps.length - 1
                    ? 'Напред'
                    : register.isPending
                      ? 'Изпращане…'
                      : 'Завърши регистрацията'}
                </Button>
              </div>
            </form>
          </Form>
        </section>
      </div>
    </div>
  );
}
