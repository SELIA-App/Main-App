import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useCategories, useEvents } from '@/application/events';
import { useMyRegistration, useRegisterForEvent } from '@/application/registrations';
import {
  type RegistrationForm,
  type SchoolCityDto,
  type SubcategoryDto,
  type TransportOptionGroupDto
} from '@/core/entities';
import { useAuth } from '../hooks/useAuth';
import { PageHeader } from '../components/admin/PageHeader';
import { RegistrationLayout } from '../components/RegistrationLayout';
import { Stepper } from '../components/registration/Stepper';
import { Button } from '../components/ui/button';
import { Form } from '../components/ui/form';
import {
  getRegistrationFormFields,
  type RegistrationFormStep,
  type RegistrationFormValue
} from './register/registerForm';
import { FormFromField } from '@/lib/form';
import { useForm, useWatch } from 'react-hook-form';
import { useSchoolCities, useSchoolsByCity } from '@/application/schools';
import { useSubcategories } from '@/application/categories';
import { useTransportOptions } from '@/application/transportOptions';
import { toast } from 'sonner';
import { registerRoute } from '../router';
import { useLogto } from '@logto/react';
import { gateways } from '../../services/container';

export function RegisterPage() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const navigate = useNavigate();
  const events = useEvents();
  const { eventId } = registerRoute.useParams();
  const myReg = useMyRegistration(eventId || undefined, isAuthenticated);

  const selectedEvent = (events.data ?? []).find(ev => ev.id === eventId);

  useEffect(() => {
    if (isAuthLoading || isAuthenticated) return;
    login();
  }, [isAuthLoading, isAuthenticated]);

  // Already registered for the chosen event → view/edit it on the detail page.
  const existing = isAuthenticated ? (myReg.data ?? null) : null;
  useEffect(() => {
    if (eventId && existing) {
      navigate({ to: '/me/$eventId', params: { eventId }, replace: true });
    }

    if (
      selectedEvent != null &&
      (selectedEvent.status !== 'open' ||
        Date.now() < new Date(selectedEvent.registrationOpensAt!).getTime() ||
        Date.now() > new Date(selectedEvent.registrationClosesAt!).getTime())
    )
      navigate({ to: '/me' });
  }, [eventId, selectedEvent, existing, navigate]);

  return (
    <RegistrationLayout>
      <div className='space-y-6'>
        <PageHeader
          eyebrow='Нова регистрация'
          title='Регистрация за събитие'
          description='Може да се върнете назад без да губите въведеното.'
        />

        <RegistrationWizard key={eventId} eventId={eventId} eventName={selectedEvent?.name ?? 'Събитие'} />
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
  [v, cities, subcategories, transportOptions];
  return {} as any;
  // const organized = v.transport.type === 'organized' && v.transport.location != null;
  // // Only answers to the chosen route's questions go out — a draft may still
  // // hold answers from a route the participant switched away from.
  // const transportationOptions = organized
  //   ? Object.fromEntries(
  //       transportGroupsFor(transportOptions, v.transport.location)
  //         .map(group => [group.id, v.transport.options?.[group.id]] as const)
  //         .filter((entry): entry is readonly [string, string] => !!entry[1])
  //     )
  //   : null;
  // const hasInvoiceDetails =
  //   (v.accomodation.type !== 'standalone' || v.transport.type !== 'standalone') &&
  //   v.payment.payerType !== 'self' &&
  //   !(v.payment.payerType === 'school' && v.me.role === 'student');

  // return {
  //   participationRole: v.me.role! === 'principal' ? 'director' : v.me.role!,
  //   categoryId: v.me.category!,
  //   subcategoryId: resolveSubcategory(Number(v.me.grade!), subcategories)?.id,
  //   grade: Number(v.me.grade!),
  //   schoolId: v.me.school!,
  //   region: cities.find(c => c.settlement === v.me.city)?.region,
  //   settlement: v.me.city,
  //   diet: v.accomodation.food === 'herbivore' ? 'vegetarian' : v.accomodation.food,
  //   tshirtSize: v.me.shirt.size,
  //   transportationType: organized ? transportRouteFor(v.transport.location!) : 'personal',
  //   transportationDetails: null,
  //   transportationOptions,
  //   accommodationType: v.accomodation.type === 'standalone' ? 'personal' : 'organized',
  //   guardianSubject: `${v.chaperone.type} ${v.chaperone.name ?? ''} ${v.chaperone.phoneNumber ?? ''}`,
  //   benefactorType:
  //     v.payment.payerType === 'self'
  //       ? 'personal'
  //       : v.payment.payerType === 'company'
  //         ? 'organization'
  //         : 'school',
  //   benefactorEik: hasInvoiceDetails ? v.payment.invoiceDetails?.id : null,
  //   benefactorCompanyName: hasInvoiceDetails ? v.payment.invoiceDetails?.name : null,
  //   benefactorDetails: hasInvoiceDetails
  //     ? `${v.payment.invoiceDetails?.address ?? ''} ${v.payment.invoiceDetails?.acountablePerson ?? ''} ${v.payment.invoiceDetails?.vat ?? ''}`
  //     : null
  // };
}

function RegistrationWizard({ eventId, eventName }: { eventId: string; eventName: string }) {
  const logto = useLogto();
  const navigate = useNavigate();
  const [birthdate, setBirthdate] = useState(new Date());

  useEffect(() => {
    logto.getIdTokenClaims().then((claims: any) => {
      if (claims.birthdate == null) return;
      setBirthdate(new Date(claims.birthdate));
    });
  }, []);

  const [step, setStep] = useState<RegistrationFormStep>('me');

  const formInitialValue = useMemo(
    (): RegistrationFormValue =>
      loadDraft(eventId) ?? {
        me: { shirt: {} },
        chaperone: {},
        accomodation: {},
        transport: {},
        payment: {
          all: { invoiceDetails: {} },
          accomodation: { invoiceDetails: {} },
          transport: { invoiceDetails: {} }
        }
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
      birthdate,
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

  const isLoadingCompanyDetails = useRef<string | null>(null);

  useEffect(() => {
    if (steps.includes(step)) return;
    setStep(steps[0]);
  }, [step, steps.join('|')]);

  useEffect(() => {
    const sub = form.watch(values => saveDraft(eventId, values as RegistrationFormValue));
    return () => sub.unsubscribe();
  }, [eventId, form]);

  async function loadCompanyDetails(paymentName: 'all' | 'accomodation' | 'transport') {
    const eik = value.payment[paymentName].invoiceDetails.id;
    if (!/^[0-9]{9,13}$/.test(eik ?? '') || isLoadingCompanyDetails.current === eik) return;

    isLoadingCompanyDetails.current = eik ?? null;

    try {
      const companyDetails = await gateways.invoice.getCompanyDetails(eik!);
      if (companyDetails == null) return;

      if (companyDetails.name && !form.getFieldState(`payment.${paymentName}.invoiceDetails.name`).isTouched)
        form.setValue(`payment.${paymentName}.invoiceDetails.name`, companyDetails.name);

      if (
        companyDetails.address &&
        !form.getFieldState(`payment.${paymentName}.invoiceDetails.address`).isTouched
      )
        form.setValue(`payment.${paymentName}.invoiceDetails.address`, companyDetails.address);

      if (
        companyDetails.mol &&
        !form.getFieldState(`payment.${paymentName}.invoiceDetails.acountablePerson`).isTouched
      )
        form.setValue(`payment.${paymentName}.invoiceDetails.acountablePerson`, companyDetails.mol);

      if (companyDetails.vat && !form.getFieldState(`payment.${paymentName}.invoiceDetails.vat`).isTouched)
        form.setValue(`payment.${paymentName}.invoiceDetails.vat`, companyDetails.vat);
    } catch {}

    if (isLoadingCompanyDetails.current === eik) isLoadingCompanyDetails.current = null;
  }

  useEffect(() => void loadCompanyDetails('all'), [value.payment.all.invoiceDetails.id]);

  useEffect(() => void loadCompanyDetails('accomodation'), [value.payment.accomodation.invoiceDetails.id]);

  useEffect(() => void loadCompanyDetails('transport'), [value.payment.transport.invoiceDetails.id]);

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
