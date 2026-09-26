import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useCategories, useEvents } from '@/application/events';
import { useMyRegistration, useRegisterForEvent } from '@/application/registrations';
import {
  type PaymentInfo,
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
  resolveSubcategory,
  transportGroupsFor,
  transportRouteFor,
  type RegistrationFormStep,
  type RegistrationFormValue
} from './register/registerForm';
import { FormFromField } from '@/lib/form';
import { areFormFieldsValid } from '@/lib/form-validation';
import { useForm, useWatch } from 'react-hook-form';
import { useSchoolCities, useSchoolsByCity } from '@/application/schools';
import { useSubcategories } from '@/application/categories';
import { useTransportOptions } from '@/application/transportOptions';
import { toast } from 'sonner';
import { registerRoute } from '../router';
import { gateways } from '../../services/container';
import { useMyProfile } from '@/application/me';
import { Skeleton } from '../components/ui/skeleton';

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
  { me, chaperone, accommodation, transport, payment }: RegistrationFormValue,
  cities: SchoolCityDto[],
  subcategories: SubcategoryDto[],
  transportOptions: TransportOptionGroupDto[] = []
): RegistrationForm {
  const payload: RegistrationForm = {
    participationRole: me.role!
  };

  if (me.role === 'student') {
    payload.categoryId = me.category;
    payload.grade = Number(me.grade!);
    payload.subcategoryId = resolveSubcategory(payload.grade, subcategories)?.id;
  }

  if (me.role === 'student' || me.role === 'teacher' || me.role === 'director')
    payload.schoolId = me.school;

  payload.region = cities.find(c => c.settlement === me.city)?.region;
  payload.settlement = me.city;

  if (accommodation.type === 'organized')
    payload.diet = accommodation.food;

  payload.tshirtSize = me.shirt.size;
  payload.tshirtGender = me.shirt.gender;

  if (me.role === 'student') {
    payload.guardianType = chaperone.type;

    payload.parentName = chaperone.parentName;
    payload.parentPhoneNumber = chaperone.parentPhoneNumber;

    if (chaperone.type !== 'standalone' && chaperone.type !== 'parent') {
      payload.guardianName = chaperone.name;
      payload.guardianPhoneNumber = chaperone.phoneNumber;
    }
  }

  payload.transportationType = transport.type === 'personal' ? 'personal' : transportRouteFor(transport.location!);
  if (payload.transportationType !== 'personal') {
    const options = transportGroupsFor(transportOptions, transport.location);
    payload.transportationOptions = Object.fromEntries(
      options
        .map(option => [option.id, transport.options?.[option.id]!] as const)
        .filter(([_, value]) => value != null)
    );
  }

  payload.accommodationType = accommodation.type;

  const updatePaymentPayload = (name: 'all' | 'transport' | 'accommodation') => {
    const value = payment[name];

    const paymentPayload: PaymentInfo = { payerType: value.payerType };
    payload.payment![name] = paymentPayload;

    if (value.payerType === 'grant') {
      paymentPayload.grantSource = value.grantSource?.trim();
      return;
    }

    if (value.payerType === 'school' && me.role === 'student') return;

    paymentPayload.transactionType = value.transactionType;

    if (value.payerType === 'self') return;

    paymentPayload.invoiceDetails = value.invoiceDetails;
  };

  if (transport.type !== 'personal' || accommodation.type !== 'personal') {
    payload.payment = {};

    if (transport.type === 'personal') updatePaymentPayload('accommodation');
    else if (accommodation.type === 'personal') updatePaymentPayload('transport');
    else if (payment.type === 'unified') updatePaymentPayload('all');
    else {
      updatePaymentPayload('accommodation');
      updatePaymentPayload('transport');
    }
  }

  return payload;
}

function RegistrationWizard({ eventId, eventName }: { eventId: string; eventName: string }) {
  const { isAuthenticated } = useAuth();

  const profile = useMyProfile(isAuthenticated);
  const navigate = useNavigate();

  const [step, setStep] = useState<RegistrationFormStep>('me');

  useEffect(() => {
    if (profile.data == null) return;

    if (
      profile.data.givenName == null ||
      profile.data.middleName == null ||
      profile.data.familyName == null ||
      profile.data.birthdate == null ||
      profile.data.gender == null
    ) {
      setStep('profile');
      form.reset(v => ({
        ...v,
        profile: {
          name: { first: v.profile?.name?.first || profile.data?.givenName || undefined, middle: v.profile?.name?.middle || profile.data?.middleName || undefined, last: v.profile?.name?.last || profile.data?.familyName || undefined },
          birthdate: v.profile?.birthdate || profile.data?.birthdate || undefined,
          gender: v.profile?.gender || (profile.data?.gender as any) || undefined
        }
      }));
    }
  }, [profile.data]);

  const formInitialValue = useMemo(
    (): RegistrationFormValue =>
      loadDraft(eventId) ?? {
        profile: { name: {} },
        me: { shirt: {} },
        chaperone: {},
        accommodation: {},
        transport: {},
        payment: {
          all: { invoiceDetails: {} },
          accommodation: { invoiceDetails: {} },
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
      profile.data ?? null,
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

  const isCurrentStepValid = areFormFieldsValid(
    fields.filter(field => field.name === step),
    value
  );

  const isLoadingCompanyDetails = useRef<string | null>(null);

  useEffect(() => {
    if (steps.includes(step)) return;
    setStep(steps[0]);
  }, [step, steps.join('|')]);

  useEffect(() => {
    const sub = form.watch(values => saveDraft(eventId, values as RegistrationFormValue));
    return () => sub.unsubscribe();
  }, [eventId, form]);

  async function loadCompanyDetails(paymentName: 'all' | 'accommodation' | 'transport') {
    const eik = value.payment[paymentName].invoiceDetails.eik;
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
        !form.getFieldState(`payment.${paymentName}.invoiceDetails.mol`).isTouched
      )
        form.setValue(`payment.${paymentName}.invoiceDetails.mol`, companyDetails.mol);

      if (companyDetails.vat && !form.getFieldState(`payment.${paymentName}.invoiceDetails.vat`).isTouched)
        form.setValue(`payment.${paymentName}.invoiceDetails.vat`, companyDetails.vat);
    } catch {}

    if (isLoadingCompanyDetails.current === eik) isLoadingCompanyDetails.current = null;
  }

  useEffect(() => void loadCompanyDetails('all'), [value.payment.all.invoiceDetails.eik]);

  useEffect(() => void loadCompanyDetails('accommodation'), [value.payment.accommodation.invoiceDetails.eik]);

  useEffect(() => void loadCompanyDetails('transport'), [value.payment.transport.invoiceDetails.eik]);

  async function next() {
    const nextStep = steps[stepIndex + 1];
    const ok = await form.trigger([step]);
    if (!ok) return;

    if (nextStep != null) setStep(nextStep);
    else submit();
  }

  async function submit() {
    if (value.profile.birthdate != null) {
      await gateways.me.patchFields({
        givenName: value.profile.name.first,
        middleName: value.profile.name.middle,
        familyName: value.profile.name.last,
        birthdate: value.profile.birthdate,
        gender: value.profile.gender
      });

      profile.refetch();
    }

    const teacherSubject = value.me.teacherSubject?.trim();
    if (value.me.role === 'teacher' && teacherSubject) {
      await gateways.account.updateCustomData({
        teacherSubject
      });
    }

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

  if (!isAuthenticated || profile.isPending)
    return <Skeleton className='w-full h-100' />;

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
            <form className='space-y-6' autoComplete='off'>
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
                <Button type='button' onClick={next} disabled={register.isPending || !isCurrentStepValid}>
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
