import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useCategories, useEvents } from '@/application/events';
import { useMyRegistrations, useRegisterForEvent } from '@/application/registrations';
import {
  missingProfileFields,
  type PaymentInfo,
  type RegistrationForm,
  type SchoolCityDto,
  type CategoryDto,
  type SubcategoryDto,
  type TransportOptionGroupDto
} from '@/core/entities';
import { labelToSend } from '@/ui/lib/categoryLabels';
import { useAuth } from '../hooks/useAuth';
import { PageHeader } from '../components/admin/PageHeader';
import { RegistrationLayout } from '../components/RegistrationLayout';
import { Stepper } from '../components/registration/Stepper';
import { Button } from '../components/ui/button';
import { Form } from '../components/ui/form';
import {
  getRegistrationFormFields,
  COMPANY_EIK_PATTERN,
  isGradeGroupEquivalent,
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
import { ApiError } from '@/infrastructure/http/apiClient';
import { getRegistrationRouteState } from './register/registrationRouteState';

type ValidationIssue = {
  path?: Array<string | number>;
  message?: string;
};

function getValidationIssues(error: unknown): ValidationIssue[] {
  if (!(error instanceof ApiError) || error.status !== 400) return [];
  return Array.isArray(error.issues) ? (error.issues as ValidationIssue[]) : [];
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function RegisterPage() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const navigate = useNavigate();
  const events = useEvents(isAuthenticated);
  const { eventId } = registerRoute.useParams();
  const isValidUuid = UUID_REGEX.test(eventId);
  const myRegs = useMyRegistrations(isAuthenticated);

  const selectedEvent = isValidUuid
    ? (events.data ?? []).find(ev => ev.id === eventId) ?? null
    : null;

  useEffect(() => {
    if (isAuthLoading || isAuthenticated) return;
    login();
  }, [isAuthLoading, isAuthenticated, login]);

  // Already registered for the chosen event → view/edit it on the detail page.
  const existingEntry = isAuthenticated
    ? (myRegs.data.find(r => r.event.id === eventId) ?? null)
    : null;
  const existing = existingEntry?.registration ?? null;
  const existingSlug = existingEntry?.event.slug;
  const routeState = getRegistrationRouteState({
    isAuthLoading,
    isAuthenticated,
    eventsStatus: events.status,
    registrationsStatus: myRegs.status,
    selectedEvent,
    hasExistingRegistration: existing !== null,
    now: Date.now(),
  });

  useEffect(() => {
    if (routeState === 'existing') {
      if (existingSlug) navigate({ to: '/me/$eventSlug', params: { eventSlug: existingSlug }, replace: true });
      return;
    }

    if (routeState === 'missing' || routeState === 'closed') {
      toast.error(routeState === 'missing'
        ? 'Събитието не съществува или регистрацията не е активна.'
        : 'Регистрацията за това събитие не е активна.');
      navigate({ to: '/me', replace: true });
    }
  }, [existingSlug, routeState, navigate]);

  if (routeState === 'loading' || routeState === 'existing') {
    return (
      <RegistrationLayout photoBackground recitalTheme>
        <div className='registration-page space-y-8 max-w-3xl mx-auto py-8'>
          <Skeleton className='h-10 w-64 mb-4'>
            <span className='sr-only'>Зареждане...</span>
          </Skeleton>
          <Skeleton className='h-5 w-96 mb-8'>
            <span className='sr-only'>Зареждане...</span>
          </Skeleton>
          <Skeleton className='h-96 w-full rounded-xl'>
            <span className='sr-only'>Зареждане...</span>
          </Skeleton>
        </div>
      </RegistrationLayout>
    );
  }

  if (routeState === 'error') {
    return (
      <RegistrationLayout photoBackground recitalTheme>
        <div className='registration-page max-w-md mx-auto py-16 text-center' role='alert'>
          <h2 className='text-2xl font-bold tracking-tight'>Не успяхме да заредим регистрацията</h2>
          <p className='mt-3 text-muted-foreground'>Проверете връзката си и опитайте отново.</p>
          <Button className='mt-6' onClick={() => void Promise.all([events.refetch(), myRegs.refetch()])}>
            Опитай отново
          </Button>
        </div>
      </RegistrationLayout>
    );
  }

  if (routeState === 'missing' || routeState === 'closed') {
    return (
      <RegistrationLayout photoBackground recitalTheme>
        <div className='registration-page space-y-8 max-w-md mx-auto py-16 text-center'>
          <div className='space-y-3'>
            <h2 className='text-2xl font-bold tracking-tight'>
              {routeState === 'missing' ? 'Събитието не е намерено' : 'Регистрацията не е активна'}
            </h2>
            <p className='text-muted-foreground'>
              {routeState === 'missing'
                ? 'Събитието не съществува.'
                : 'Регистрацията за това събитие в момента не е активна.'}
            </p>
          </div>
          <Button onClick={() => navigate({ to: '/me', replace: true })}>
            Към началната страница
          </Button>
        </div>
      </RegistrationLayout>
    );
  }

  return (
    <RegistrationLayout photoBackground recitalTheme>
      <div className='registration-page space-y-8'>
        <div className='registration-heading'>
          <PageHeader
            eyebrow='Нова регистрация'
            title='Регистрация за събитие'
            description='Може да се върнете назад, без да губите въведеното.'
          />
        </div>

        <RegistrationWizard key={eventId} eventId={eventId} eventSlug={selectedEvent!.slug} eventName={selectedEvent!.name} />
      </div>
    </RegistrationLayout>
  );
}

const draftKey = (eventId: string) => `selia:reg-draft:${eventId}`;

function loadDraft(eventId: string): RegistrationFormValue | null {
  try {
    const raw = localStorage.getItem(draftKey(eventId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveDraft(eventId: string, values: RegistrationFormValue): void {
  try {
    localStorage.setItem(draftKey(eventId), JSON.stringify(values));
  } catch {}
}

function clearDraft(eventId: string): void {
  try {
    localStorage.removeItem(draftKey(eventId));
  } catch {}
}

function buildPayload(
  { me, chaperone, accommodation, transport, payment }: RegistrationFormValue,
  cities: SchoolCityDto[],
  subcategories: SubcategoryDto[],
  categories: CategoryDto[],
  transportOptions: TransportOptionGroupDto[] = []
): RegistrationForm {
  const isDriver = me.role === 'driver';

  const payload: RegistrationForm = {
    participationRole: me.role!,
    region: cities.find(c => c.settlement === me.city)?.region ?? '',
    settlement: me.city ?? '',
    tshirtSize: me.shirt.size!,
    tshirtGender: me.shirt.gender!,
    transportationType:
      isDriver || transport.type === 'personal' ? 'personal' : transportRouteFor(transport.location!),
    accommodationType: accommodation.type!
  };

  if (me.role === 'student') {
    payload.categoryId = me.category;
    payload.grade = Number(me.grade!);
    payload.subcategoryId = resolveSubcategory(payload.grade, subcategories)?.id;
    payload.categoryLabelId = labelToSend(categories, me.category, me.categoryLabel);
  }

  payload.schoolId = me.school;

  if (accommodation.type === 'organized')
    payload.diet = accommodation.food;

  if (me.role === 'student') {
    payload.guardianType = chaperone.type;

    payload.parentName = chaperone.parentName;
    payload.parentPhoneNumber = chaperone.parentPhoneNumber;

    if (chaperone.type !== 'standalone' && chaperone.type !== 'parent') {
      payload.guardianName = chaperone.name;
      payload.guardianPhoneNumber = chaperone.phoneNumber;
    }
  }

  if (payload.transportationType !== 'personal') {
    const options = transportGroupsFor(transportOptions, transport.location);
    payload.transportationOptions = Object.fromEntries(
      options.flatMap(option => {
        const value = transport.options?.[option.id];
        return value == null ? [] : [[option.id, value] as const];
      })
    );
  }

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

  if (payload.transportationType !== 'personal' || accommodation.type !== 'personal') {
    payload.payment = {};

    if (payload.transportationType === 'personal') updatePaymentPayload('accommodation');
    else if (accommodation.type === 'personal') updatePaymentPayload('transport');
    else if (payment.type === 'unified') updatePaymentPayload('all');
    else {
      updatePaymentPayload('accommodation');
      updatePaymentPayload('transport');
    }
  }

  return payload;
}

function RegistrationWizard({ eventId, eventSlug, eventName }: { eventId: string; eventSlug: string; eventName: string }) {
  const { isAuthenticated } = useAuth();

  const profile = useMyProfile(isAuthenticated);
  const navigate = useNavigate();

  const [step, setStep] = useState<RegistrationFormStep>('me');
  const [validationAttemptedStep, setValidationAttemptedStep] = useState<RegistrationFormStep | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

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

  useEffect(() => {
    if (profile.data == null) return;

    // Any empty field (null, "" or whitespace) sends the user to the profile
    // step, which then shows only the fields that are missing.
    const missing = missingProfileFields(profile.data);
    if (missing.size > 0) {
      setStep('profile');
      // Fields on file come from the profile; missing ones keep what the user
      // already typed (e.g. from a restored draft).
      const known = profile.data;
      form.reset(v => ({
        ...v,
        profile: {
          name: {
            first: missing.has('givenName') ? v.profile?.name?.first || undefined : known.givenName ?? undefined,
            middle: missing.has('middleName') ? v.profile?.name?.middle || undefined : known.middleName ?? undefined,
            last: missing.has('familyName') ? v.profile?.name?.last || undefined : known.familyName ?? undefined
          },
          birthdate: missing.has('birthdate') ? v.profile?.birthdate || undefined : known.birthdate ?? undefined,
          gender: missing.has('gender') ? v.profile?.gender || undefined : (known.gender as any) ?? undefined
        }
      }));
    }
  }, [profile.data, form]);

  useEffect(() => {
    if (value.me?.role !== 'driver' || value.transport?.type === 'personal') return;

    form.setValue('transport.type', 'personal', {
      shouldDirty: true,
      shouldValidate: true
    });
  }, [form, value.me?.role, value.transport?.type]);

  const register = useRegisterForEvent(eventId);

  const cities = useSchoolCities();
  const schools = useSchoolsByCity(value.me?.city);
  const categories = useCategories(eventId);
  const subcategories = useSubcategories(value.me?.category);
  const transportOptions = useTransportOptions(eventId);
  const [isCheckingGradeGroup, setIsCheckingGradeGroup] = useState(false);
  const previousCategoryRef = useRef(value.me?.category);
  const previousSubcategoriesRef = useRef<SubcategoryDto[]>(subcategories.data ?? []);
  const pendingGradeCheckRef = useRef<{ categoryId: string; grade: number; previousGroups: SubcategoryDto[] } | null>(
    null
  );

  useEffect(() => {
    const categoryId = value.me?.category;
    const previousCategoryId = previousCategoryRef.current;

    if (categoryId !== previousCategoryId) {
      // A label belongs to one category: changing it clears the choice.
      form.setValue('me.categoryLabel', undefined, { shouldDirty: true, shouldTouch: false });
      form.clearErrors(['me.grade', 'me.categoryLabel']);
      const gradeValue = form.getValues('me.grade');
      const grade = Number(gradeValue);

      pendingGradeCheckRef.current =
        previousCategoryId != null &&
        categoryId != null &&
        gradeValue != null &&
        gradeValue !== '' &&
        Number.isInteger(grade)
          ? {
              categoryId,
              grade,
              previousGroups: previousSubcategoriesRef.current
            }
          : null;
      setIsCheckingGradeGroup(pendingGradeCheckRef.current != null);
      previousCategoryRef.current = categoryId;
    }

    const pendingCheck = pendingGradeCheckRef.current;
    if (categoryId != null && subcategories.data != null) previousSubcategoriesRef.current = subcategories.data;

    if (pendingCheck == null || pendingCheck.categoryId !== categoryId) return;

    if (subcategories.isError) {
      pendingGradeCheckRef.current = null;
      setIsCheckingGradeGroup(false);
      form.setValue('me.grade', undefined, { shouldDirty: true, shouldTouch: false, shouldValidate: false });
      form.setError('me.grade', {
        type: 'category-change',
        message: 'Не успяхме да заредим възрастовите групи. Изберете категорията отново.'
      });
      return;
    }

    if (subcategories.data == null) return;

    pendingGradeCheckRef.current = null;
    setIsCheckingGradeGroup(false);
    if (isGradeGroupEquivalent(pendingCheck.grade, pendingCheck.previousGroups, subcategories.data)) return;

    form.setValue('me.grade', undefined, {
      shouldDirty: true,
      shouldTouch: false,
      shouldValidate: false
    });
    form.setError('me.grade', {
      type: 'category-change',
      message: 'Възрастовите групи за новата категория са различни. Моля, изберете клас отново.'
    });
  }, [form, subcategories.data, subcategories.isError, value.me?.category]);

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
  }, [value, profile.data, cities, schools, categories, subcategories, transportOptions.data, step]);

  const isCurrentStepValid = !isCheckingGradeGroup && areFormFieldsValid(
    fields.filter(field => field.name === step),
    value
  );

  const isLoadingCompanyDetails = useRef<string | null>(null);

  useEffect(() => {
    if (steps.includes(step)) return;
    setStep(steps[0]);
  }, [step, steps]);

  useEffect(() => {
    const sub = form.watch(values => saveDraft(eventId, values as RegistrationFormValue));
    return () => sub.unsubscribe();
  }, [eventId, form]);

  // Takes the EIK rather than reading `value`, so it stays stable across renders
  // and the effects below run only when an EIK changes.
  const loadCompanyDetails = useCallback(async (
    paymentName: 'all' | 'accommodation' | 'transport',
    rawEik: string | undefined
  ) => {
    const eik = rawEik?.trim() ?? '';
    if (!COMPANY_EIK_PATTERN.test(eik) || isLoadingCompanyDetails.current === eik) return;

    isLoadingCompanyDetails.current = eik;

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
  }, [form]);

  const allEik = value.payment.all.invoiceDetails.eik;
  const accommodationEik = value.payment.accommodation.invoiceDetails.eik;
  const transportEik = value.payment.transport.invoiceDetails.eik;

  useEffect(() => void loadCompanyDetails('all', allEik), [loadCompanyDetails, allEik]);

  useEffect(() => void loadCompanyDetails('accommodation', accommodationEik), [loadCompanyDetails, accommodationEik]);

  useEffect(() => void loadCompanyDetails('transport', transportEik), [loadCompanyDetails, transportEik]);

  async function next() {
    if (submittingRef.current || isCheckingGradeGroup) return;

    const nextStep = steps[stepIndex + 1];
    const ok = await form.trigger([step], { shouldFocus: true });
    if (!ok || !isCurrentStepValid) {
      setValidationAttemptedStep(step);
      return;
    }

    setValidationAttemptedStep(null);
    if (nextStep != null) setStep(nextStep);
    else submit();
  }

  async function submit() {
    if (submittingRef.current || isCheckingGradeGroup) return;

    if (
      value.me.role === 'student' &&
      (value.me.grade == null ||
        value.me.grade === '' ||
        resolveSubcategory(Number(value.me.grade), subcategories.data ?? []) == null)
    ) {
      setStep('me');
      setValidationAttemptedStep('me');
      form.setError('me.grade', {
        type: 'required',
        message: 'Изберете клас'
      });
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      // Send only the details the profile is missing; the rest are on file and
      // can't be changed here.
      const missing = missingProfileFields(profile.data);
      if (missing.size > 0) {
        await gateways.me.patchFields({
          givenName: missing.has('givenName') ? value.profile.name.first : undefined,
          middleName: missing.has('middleName') ? value.profile.name.middle : undefined,
          familyName: missing.has('familyName') ? value.profile.name.last : undefined,
          birthdate: missing.has('birthdate') ? value.profile.birthdate : undefined,
          gender: missing.has('gender') ? value.profile.gender : undefined
        });

        profile.refetch();
      }

      const teacherSubject = value.me.teacherSubject?.trim();
      if (value.me.role === 'teacher' && teacherSubject) {
        await gateways.me.setTeacherSubject(teacherSubject);
      }

      const payload = buildPayload(
        value,
        cities.data ?? [],
        subcategories.data ?? [],
        categories.data ?? [],
        transportOptions.data ?? []
      );

      await register.mutateAsync(payload);
    } catch (e) {
      const validationIssues = getValidationIssues(e).filter(
        issue => issue.path != null && issue.path.length > 0 && issue.message != null
      );

      if (validationIssues.length > 0) {
        for (const issue of validationIssues) {
          const fieldName = issue.path!.map(String).join('.');
          form.setError(fieldName as any, { type: 'server', message: issue.message });
        }

        const invalidStep = validationIssues
          .map(issue => String(issue.path![0]))
          .find((name): name is RegistrationFormStep => steps.includes(name as RegistrationFormStep));
        if (invalidStep != null) {
          setStep(invalidStep);
          setValidationAttemptedStep(invalidStep);
        }
      } else {
        toast.error(e instanceof Error ? e.message : 'Възникна грешка');
      }
      submittingRef.current = false;
      setIsSubmitting(false);
      return;
    }

    clearDraft(eventId);
    toast.success('Успешна регистрация');
    navigate({ to: '/me/$eventSlug', params: { eventSlug } });
  }

  if (!isAuthenticated || profile.isPending)
    return <Skeleton className='w-full h-100' />;

  return (
      <div className='registration-wizard overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10'>
      <div className='registration-wizard-body flex min-h-[42rem] flex-col lg:flex-row'>
        <aside className='registration-steps p-6 lg:w-64 lg:shrink-0'>
          <div className='mb-7 pb-1'>
            <div className='registration-event-name'>{eventName}</div>
          </div>
          <div className='registration-stepper-desktop'>
            <Stepper orientation='vertical' current={stepIndex} steps={stepLabels} completedCheck onStepClick={index => setStep(steps[index])} />
          </div>
          <div className='registration-stepper-mobile'>
            <Stepper orientation='horizontal' current={stepIndex} steps={stepLabels} completedCheck onStepClick={index => setStep(steps[index])} />
          </div>
        </aside>

        <section className='registration-form min-w-0 flex-1 p-6 lg:p-10'>
          <Form {...form}>
            <form className='flex min-h-full flex-1 flex-col gap-6' autoComplete='off'>
              <div key={step} className='registration-form-fields'>
                <div className='space-y-2'>
                  <div className='text-xs font-extrabold uppercase tracking-[0.06em] text-primary'>
                    Стъпка {stepIndex + 1} / {steps.length}
                  </div>
                  <h2 className='registration-form-title'>{stepLabels[stepIndex] ?? 'Регистрация'}</h2>
                </div>

                {validationAttemptedStep === step && !isCurrentStepValid && (
                  <p role='alert' className='text-sm font-medium text-[#b91c26]'>
                    Попълнете или коригирайте полетата, отбелязани в червено.
                  </p>
                )}

                <FormFromField
                  field={fields.find(field => field.name === step) as any}
                  form={form}
                  displayGroupLabel={false}
                  floatingTextLabels
                />
              </div>

              <div className='registration-form-actions mt-auto flex w-full items-center justify-between pt-6'>
                <Button
                  type='button'
                  variant='ghost'
                  className='mr-auto h-12 min-w-0 justify-start px-0 text-left text-base font-semibold text-[#334155] hover:bg-transparent hover:text-[#334155] active:bg-transparent disabled:opacity-70'
                  onClick={() => setStep(steps[Math.max(0, stepIndex - 1)])}
                  disabled={stepIndex === 0}>
                  Назад
                </Button>
                <Button
                  type='button'
                  className='h-12 min-w-40 px-7 text-base'
                  onClick={next}
                  data-incomplete={!isCurrentStepValid ? 'true' : undefined}
                  disabled={isSubmitting || isCheckingGradeGroup}>
                  {stepIndex < steps.length - 1
                    ? 'Напред'
                    : isSubmitting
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
