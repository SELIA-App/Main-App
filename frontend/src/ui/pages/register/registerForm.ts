import {
  TRANSPORT_ROUTE_LABELS,
  type CategoryDto,
  type OrganizedTransportationType,
  type SchoolCityDto,
  type SchoolDto,
  type SubcategoryDto,
  type TransportOptionGroupDto
} from '@/core/entities';
import { isOver18 } from '@/lib/datetime';
import { FormFieldType, type FormFields, type GroupFormField, type SelectOption } from '@/lib/form';
import type { UseQueryResult } from '@tanstack/react-query';
import {
  Banknote,
  Bed,
  Building2,
  Bus,
  CircleStar,
  GraduationCap,
  HandHeart,
  House,
  Landmark,
  Leaf,
  Link,
  Road,
  School,
  ShieldUser,
  Unlink,
  User,
  Utensils
} from 'lucide-react';

export const RegistrationRole = ['student', 'teacher', 'principal', 'parent', 'chaperone'] as const;

export const ShirtSize = ['xs', 's', 'm', 'l', 'xl', 'xxl'] as const;
export const ShirtGender = ['male', 'female'] as const;

export const ChaperoneType = ['standalone', 'teacher', 'parent', 'chaperone'] as const;

export const AccomodationType = ['hotel', 'standalone'] as const;
export const FoodType = ['omnivore', 'herbivore'] as const;

export const TransportType = ['organized', 'standalone'] as const;
export const TransportLocation = ['sofia', 'plovdiv'] as const;

/** The registration enum value for a wizard location ("plovdiv" → "organized_plovdiv"). */
export const transportRouteFor = (
  location: (typeof TransportLocation)[number]
): OrganizedTransportationType => `organized_${location}`;

/**
 * The event's configured questions for the route the participant picked — the
 * admin decides stops/times/directions per event, nothing is hardcoded here.
 */
export function transportGroupsFor(
  groups: TransportOptionGroupDto[],
  location: (typeof TransportLocation)[number] | undefined
): TransportOptionGroupDto[] {
  if (location == null) return [];
  const route = transportRouteFor(location);
  return groups.filter(g => g.transportationType === route);
}

export const PaymentType = ['unified', 'separate'] as const;

export const PayerType = ['self', 'school', 'company', 'grant'] as const;
export const TransactionType = ['bank-transfer', 'cash'] as const;

export function resolveSubcategory(grade: number, subcategories: SubcategoryDto[]): SubcategoryDto | null {
  return (
    subcategories.find(
      s => (s.minGrade == null || grade >= s.minGrade) && (s.maxGrade == null || grade <= s.maxGrade)
    ) ?? null
  );
}

export type PaymentFormValue = {
  payerType?: (typeof PayerType)[number];
  transactionType?: (typeof TransactionType)[number];

  invoiceDetails: {
    id?: string;
    name?: string;
    address?: string;
    vat?: string;
    acountablePerson?: string;
  };
};

export type RegistrationFormValue = {
  me: {
    city?: string;
    role?: (typeof RegistrationRole)[number];
    school?: string;
    category?: string;
    grade?: string;
    shirt: {
      size?: (typeof ShirtSize)[number];
      gender?: (typeof ShirtGender)[number];
    };
  };
  chaperone: {
    type?: (typeof ChaperoneType)[number];
    name?: string;
    phoneNumber?: string;
    parentName?: string;
    parentPhoneNumber?: string;
  };
  accomodation: {
    type?: (typeof AccomodationType)[number];
    food?: (typeof FoodType)[number];
  };
  transport: {
    type?: (typeof TransportType)[number];
    location?: (typeof TransportLocation)[number];
    /** Answers keyed by transport option group id. */
    options?: Record<string, string>;
  };
  payment: {
    type?: (typeof PaymentType)[number];
    all: PaymentFormValue;
    accomodation: PaymentFormValue;
    transport: PaymentFormValue;
  };
};

export type RegistrationFormStep = keyof RegistrationFormValue;

export const getRegistrationFormFields = (
  value: RegistrationFormValue,
  birthdate: Date,
  cities: UseQueryResult<NoInfer<SchoolCityDto[]>, Error>,
  schools: UseQueryResult<NoInfer<SchoolDto[]>, Error>,
  categories: UseQueryResult<NoInfer<CategoryDto[]>, Error>,
  subcategories: UseQueryResult<NoInfer<SubcategoryDto[]>, Error>,
  transportOptions: TransportOptionGroupDto[] = []
): FormFields<RegistrationFormValue> => {
  const isParticipantOver18 = isOver18(birthdate);

  const gradeOptions: SelectOption<string>[] =
    subcategories.data
      ?.flatMap(sub =>
        Array.from(
          {
            length: (sub.maxGrade ?? 12) - (sub.minGrade ?? 7) + 1
          },
          (_, i) => {
            const grade = (sub.minGrade ?? 7) + i;

            return {
              value: grade.toString(),
              label: `${grade}. клас (${sub.name})`
            };
          }
        )
      )
      .sort((a, b) => Number(a.value) - Number(b.value)) ?? [];

  const getPaymentFormGroup = (
    name: 'all' | 'accomodation' | 'transport',
    subject: string,
    hidden: boolean = false
  ): GroupFormField<PaymentFormValue, 'all' | 'accomodation' | 'transport'> => {
    const paymentValue = value.payment[name];

    return {
      type: FormFieldType.Group,
      name,
      label: `Плащане на ${subject}`,
      className: 'grid gap-4 sm:grid-cols-1',
      hidden,
      fields: [
        {
          type: FormFieldType.RadioCard,
          name: 'payerType',
          label: 'Кой ще плати?',
          rules: { required: 'Изберете кой ще плати' },
          options: [
            { value: 'self', label: 'Сам ще си платя', icon: User },
            ...(value.me.role === 'student'
              ? ([
                  { value: 'school', label: 'Училището ще плати', icon: School },
                  { value: 'grant', label: 'Със стипендия', icon: CircleStar }
                ] as const)
              : value.me.role === 'teacher' || value.me.role === 'principal'
                ? ([{ value: 'school', label: 'Училището ще плати', icon: School }] as const)
                : []),
            { value: 'company', label: 'Фирма, чрез фактура', icon: Building2 }
          ]
        },
        {
          type: FormFieldType.RadioCard,
          name: 'transactionType',
          label: 'Как ще платите?',
          rules: { required: 'Изберете метод на плащане' },
          hidden:
            paymentValue.payerType == null ||
            paymentValue.payerType === 'grant' ||
            (paymentValue.payerType === 'school' && value.me.role === 'student'),
          options: [
            { value: 'bank-transfer', label: 'С банков превод', icon: Landmark },
            { value: 'cash', label: 'В брой', icon: Banknote }
          ]
        },
        {
          type: FormFieldType.Group,
          name: 'invoiceDetails',
          label: 'Данни за фактура',
          className: 'grid gap-4 sm:grid-cols-1',
          hidden:
            paymentValue.payerType == null ||
            paymentValue.payerType === 'self' ||
            paymentValue.payerType === 'grant' ||
            (paymentValue.payerType === 'school' && value.me.role === 'student'),
          hiddenText:
            paymentValue.payerType === 'school' && value.me.role === 'student'
              ? 'Фактурата се издава на вашето училището — няма нужда да въвеждате нищо повече.'
              : undefined,
          fields: [
            {
              type: FormFieldType.Text,
              name: 'id',
              label: 'ЕИК',
              rules: { required: 'Въведете ЕИК' },
              placeholder: 'ЕИК…'
            },
            {
              type: FormFieldType.Text,
              name: 'name',
              label: 'Име на фирма/училище',
              rules: { required: 'Въведете име' },
              placeholder: 'Име…'
            },
            {
              type: FormFieldType.Text,
              name: 'address',
              label: 'Адрес на фирма/училище',
              rules: { required: 'Въведете адрес' },
              placeholder: 'Адрес…'
            },
            {
              type: FormFieldType.Text,
              name: 'acountablePerson',
              label: 'МОЛ',
              rules: { required: 'Въведете МОЛ' },
              placeholder: 'МОЛ…'
            },
            {
              type: FormFieldType.Text,
              name: 'vat',
              label: 'Номер по ДДС',
              placeholder: 'Номер по ДДС…'
            }
          ]
        }
      ]
    };
  };

  return [
    {
      type: FormFieldType.Group,
      label: 'Участие',
      name: 'me',
      className: 'grid gap-4 sm:grid-cols-1',
      fields: [
        {
          type: FormFieldType.Select,
          name: 'city',
          label: 'Град',
          rules: { required: 'Изберете град' },
          isCombobox: true,
          placeholder: cities.isLoading ? 'Зареждане…' : 'Изберете град…',
          searchPlaceholder: 'Търсене на град…',
          options: (cities.data ?? []).map(c => ({
            value: c.settlement,
            label: c.settlement
          })),
          dependentFields: ['me.school']
        },
        {
          type: FormFieldType.Select,
          name: 'role',
          label: 'Роля',
          rules: { required: 'Изберете роля' },
          placeholder: 'Изберете роля…',
          className: 'w-full',
          options: [
            { label: 'Ученик', value: 'student' },
            ...(isParticipantOver18
              ? ([
                  { label: 'Учител', value: 'teacher' },
                  { label: 'Директор', value: 'principal' },
                  { label: 'Родител', value: 'parent' },
                  { label: 'Придружител', value: 'chaperone' }
                ] as const)
              : [])
          ]
        },
        {
          type: FormFieldType.Select,
          name: 'school',
          label: 'Училище',
          rules: { required: 'Изберете училище' },
          isCombobox: true,
          hidden: value.me.role !== 'student' && value.me.role !== 'teacher' && value.me.role !== 'principal',
          placeholder: cities.isLoading ? 'Зареждане…' : 'Изберете училище…',
          searchPlaceholder: 'Търсене на училище…',
          options: (schools.data ?? []).map(c => ({
            value: c.id,
            label: c.fullName
          }))
        },
        {
          type: FormFieldType.Select,
          name: 'category',
          label: 'Категория',
          rules: { required: 'Изберете категория' },
          hidden: value.me.role !== 'student',
          className: 'w-full',
          placeholder: cities.isLoading ? 'Зареждане…' : 'Изберете категория…',
          options: (categories.data ?? []).map(c => ({
            value: c.id,
            label: c.name
          })),
          dependentFields: ['me.grade']
        },
        {
          type: FormFieldType.Select,
          name: 'grade',
          label: 'Клас',
          rules: { required: 'Изберете клас' },
          hidden: value.me.role !== 'student',
          className: 'w-full',
          placeholder: cities.isLoading ? 'Зареждане…' : 'Изберете клас…',
          options: gradeOptions
        },
        {
          type: FormFieldType.Group,
          name: 'shirt',
          hidden: value.me.role == null,
          className: 'grid gap-4 sm:grid-cols-2',
          fields: [
            {
              type: FormFieldType.Select,
              name: 'size',
              label: 'Размер блуза',
              className: 'w-full',
              rules: { required: 'Изберете размер на блуза' },
              placeholder: 'Изберете размер на блуза…',
              options: ShirtSize.map(s => ({ value: s, label: s.toUpperCase() }))
            },
            {
              type: FormFieldType.Select,
              name: 'gender',
              label: 'Вид блуза',
              className: 'w-full',
              rules: { required: 'Изберете вид блуза' },
              placeholder: 'Изберете вид блуза…',
              options: [
                { value: 'male', label: 'Мъжка' },
                { value: 'female', label: 'Женска' }
              ]
            }
          ]
        }
      ]
    },
    {
      type: FormFieldType.Group,
      label: 'Придружител',
      name: 'chaperone',
      hidden: value.me.role !== 'student',
      className: 'grid gap-4 sm:grid-cols-1',
      fields: [
        {
          type: FormFieldType.RadioCard,
          name: 'type',
          label: 'Кой ще ви придружава?',
          rules: { required: 'Изберете вид придружител' },
          options: [
            ...(isParticipantOver18
              ? ([{ value: 'standalone', label: 'Ще бъда сам', icon: User }] as const)
              : []),
            { value: 'teacher', label: 'Учител', icon: GraduationCap },
            { value: 'parent', label: 'Родител', icon: HandHeart },
            { value: 'chaperone', label: 'Друг придружител', icon: ShieldUser }
          ]
        },
        {
          type: FormFieldType.Text,
          name: 'parentName',
          label: 'Име на ваш родител',
          rules: { required: 'Въведете името на ваш родител' },
          placeholder: 'Името на ваш родител…'
        },
        {
          type: FormFieldType.Text,
          name: 'parentPhoneNumber',
          label: 'Телефон на ваш родител',
          rules: { required: 'Въведете телефонния номер на ваш родител', pattern: /^\+?[\d\s\-()]+$/g },
          placeholder: 'Телефонния номер на ваш придружител…'
        },
        {
          type: FormFieldType.Text,
          name: 'name',
          label: 'Име на придружителя',
          rules: { required: 'Въведете името на вашия придружител' },
          hidden:
            value.chaperone.type == null ||
            value.chaperone.type === 'standalone' ||
            value.chaperone.type === 'parent',
          placeholder: 'Името на вашия придружител…'
        },
        {
          type: FormFieldType.Text,
          name: 'phoneNumber',
          label: 'Телефон на придружителя',
          rules: { required: 'Въведете телефонния номер на вашия придружител', pattern: /^\+?[\d\s\-()]+$/g },
          hidden:
            value.chaperone.type == null ||
            value.chaperone.type === 'standalone' ||
            value.chaperone.type === 'parent',
          placeholder: 'Телефонния номер на вашия придружител…'
        }
      ]
    },
    {
      type: FormFieldType.Group,
      label: 'Настаняване',
      name: 'accomodation',
      className: 'grid gap-4 sm:grid-cols-1',
      fields: [
        {
          type: FormFieldType.RadioCard,
          name: 'type',
          label: 'Какъв вид настаняване ще използвате?',
          rules: { required: 'Изберете вид настаняване' },
          options: [
            { value: 'hotel', label: 'Хотел (организирано)', icon: Bed },
            { value: 'standalone', label: 'Собствено', icon: House }
          ]
        },
        {
          type: FormFieldType.RadioCard,
          name: 'food',
          label: 'Какво бихте яли?',
          rules: { required: 'Изберете вид храна' },
          hidden: value.accomodation.type !== 'hotel',
          options: [
            { value: 'omnivore', label: 'Всичко', icon: Utensils },
            { value: 'herbivore', label: 'Вегетарианско', icon: Leaf }
          ]
        }
      ]
    },
    {
      type: FormFieldType.Group,
      label: 'Транспорт',
      name: 'transport',
      className: 'grid gap-4 sm:grid-cols-1',
      fields: [
        {
          type: FormFieldType.RadioCard,
          name: 'type',
          label: 'Какъв вид транспорт ще използвате?',
          rules: { required: 'Изберете вид транспорт' },
          options: [
            { value: 'organized', label: 'Организиран', icon: Bus },
            { value: 'standalone', label: 'Собствен', icon: Road }
          ]
        },
        {
          type: FormFieldType.Select,
          name: 'location',
          label: 'От кой град бихте използвали транспорта?',
          rules: { required: 'Изберете град за транспорт' },
          placeholder: 'Изберете град…',
          hidden: value.transport.type !== 'organized',
          className: 'w-full',
          options: TransportLocation.map(location => ({
            value: location,
            label: TRANSPORT_ROUTE_LABELS[transportRouteFor(location)]
          })),
          dependentFields: ['transport.options']
        },
        {
          type: FormFieldType.Group,
          name: 'options',
          className: 'grid gap-4 sm:grid-cols-1',
          hidden: value.transport.type !== 'organized' || value.transport.location == null,
          // One field per admin-configured question for the chosen route. Few
          // choices read best as cards; longer lists fall back to a select.
          fields: transportGroupsFor(transportOptions, value.transport.location).map(group =>
            group.choices.length <= 4
              ? {
                  type: FormFieldType.RadioCard,
                  name: group.id,
                  label: group.label,
                  rules: group.required ? { required: 'Изберете отговор' } : undefined,
                  options: group.choices.map(choice => ({ value: choice, label: choice }))
                }
              : {
                  type: FormFieldType.Select,
                  name: group.id,
                  label: group.label,
                  rules: group.required ? { required: 'Изберете отговор' } : undefined,
                  placeholder: 'Изберете…',
                  className: 'w-full',
                  options: group.choices.map(choice => ({ value: choice, label: choice }))
                }
          )
        }
      ]
    },
    {
      type: FormFieldType.Group,
      label: 'Плащане',
      name: 'payment',
      className: 'grid gap-4 sm:grid-cols-1',
      hidden: value.accomodation.type === 'standalone' && value.transport.type === 'standalone',
      fields: [
        {
          type: FormFieldType.RadioCard,
          name: 'type',
          label: 'Как ще платите настаняването и транспорта?',
          rules: { required: 'Изберете начин на плащане' },
          hidden: value.accomodation.type !== 'hotel' || value.transport.type !== 'organized',
          options: [
            { value: 'unified', label: 'Заедно', icon: Link },
            { value: 'separate', label: 'Поотделно', icon: Unlink }
          ]
        },
        ...(value.accomodation.type === 'hotel' &&
        value.transport.type === 'organized' &&
        value.payment.type === 'separate'
          ? ([
              getPaymentFormGroup('accomodation', 'настаняването'),
              getPaymentFormGroup('transport', 'транспорта')
            ] as const)
          : ([
              value.accomodation.type === 'hotel' && value.transport.type === 'organized'
                ? getPaymentFormGroup('all', 'настаняването и транспорта', value.payment.type == null)
                : value.accomodation.type === 'hotel'
                  ? getPaymentFormGroup('accomodation', 'настаняването')
                  : getPaymentFormGroup('transport', 'транспорта')
            ] as const))
      ]
    }
  ];
};
