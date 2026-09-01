import type { CategoryDto, SchoolCityDto, SchoolDto, SubcategoryDto } from '@/core/entities';
import { isOver18 } from '@/lib/datetime';
import { FormFieldType, type FormFields } from '@/lib/form';
import type { UseQueryResult } from '@tanstack/react-query';
import {
  ArrowRightLeft,
  Banknote,
  Bed,
  Building2,
  Bus,
  GraduationCap,
  HandHeart,
  House,
  Landmark,
  Leaf,
  Mountain,
  Road,
  School,
  ShieldUser,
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
export const TransportDirection = ['both-ways', 'inbound', 'outbound'] as const;
export const TransportLocation = ['sofia', 'plovdiv'] as const;

export const TransportTime = {
  sofia: ['10:00', '12:00', '16:00'],
  plovdiv: ['10:00', '12:00']
} as const;

export const PayerType = ['self', 'school', 'company'] as const;
export const TransactionType = ['bank-transfer', 'cash'] as const;

export function resolveSubcategory(grade: number, subcategories: SubcategoryDto[]): SubcategoryDto | null {
  return (
    subcategories.find(
      s => (s.minGrade == null || grade >= s.minGrade) && (s.maxGrade == null || grade <= s.maxGrade)
    ) ?? null
  );
}

export type RegistrationFormValue = {
  me: {
    city?: string;
    birthDate?: string;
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
  };
  accomodation: {
    type?: (typeof AccomodationType)[number];
    food?: (typeof FoodType)[number];
  };
  transport: {
    type?: (typeof TransportType)[number];
    location?: (typeof TransportLocation)[number];
    time?: string;
    direction?: (typeof TransportDirection)[number];
  };
  payment: {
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
};

export type RegistrationFormStep = keyof RegistrationFormValue;

export const getRegistrationFormFields = (
  value: RegistrationFormValue,
  cities: UseQueryResult<NoInfer<SchoolCityDto[]>, Error>,
  schools: UseQueryResult<NoInfer<SchoolDto[]>, Error>,
  categories: UseQueryResult<NoInfer<CategoryDto[]>, Error>,
  subcategories: UseQueryResult<NoInfer<SubcategoryDto[]>, Error>
): FormFields<RegistrationFormValue> => {
  const isParticipantOver18 = value.me.birthDate == null ? false : isOver18(new Date(value.me.birthDate));

  const grades: number[] = (() => {
    if (subcategories.data == null) return [];
    const sub = subcategories.data;

    const minGrade = Math.min(7, ...sub.map(c => c.minGrade).filter(g => g != null));
    const maxGrade = Math.max(12, ...sub.map(c => c.maxGrade).filter(g => g != null));

    return Array.from({ length: maxGrade - minGrade + 1 }, (_, i) => i + minGrade);
  })();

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
          type: FormFieldType.Date,
          name: 'birthDate',
          label: 'Рожденна дата',
          rules: { required: 'Изберете рожденна дата…' },
          placeholder: 'Рожденна дата',
          dependentFields: ['me.role']
        },
        {
          type: FormFieldType.Select,
          name: 'role',
          label: 'Роля',
          rules: { required: 'Изберете роля' },
          placeholder: 'Изберете роля…',
          hidden: value.me?.birthDate == null,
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
          options: grades.map(grade => ({
            value: grade.toString(),
            label: `${grade}. клас (група: ${resolveSubcategory(grade, subcategories.data!)?.name})`
          }))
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
          name: 'name',
          label: 'Име на придружителя',
          rules: { required: 'Въведете името на вашия придружител' },
          hidden: value.chaperone.type == null || value.chaperone.type === 'standalone',
          placeholder: 'Името на вашия придружител…'
        },
        {
          type: FormFieldType.Text,
          name: 'phoneNumber',
          label: 'Телефон на придружителя',
          rules: { required: 'Въведете телефонния номер на вашия придружител', pattern: /^\+?[\d\s\-()]+$/g },
          hidden: value.chaperone.type == null || value.chaperone.type === 'standalone',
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
          options: [
            { value: 'sofia', label: 'София' },
            { value: 'plovdiv', label: 'Пловдив' }
          ],
          dependentFields: ['transport.time']
        },
        {
          type: FormFieldType.RadioCard,
          name: 'direction',
          label: 'В кои посоки бихте използвали транспорта?',
          rules: { required: 'Изберете посоки за транспорт' },
          hidden: value.transport.type !== 'organized' || value.transport.location == null,
          options: [
            { value: 'inbound', label: 'На отиване', icon: Mountain },
            { value: 'outbound', label: 'На връщане', icon: House },
            { value: 'both-ways', label: 'И в двете посоки', icon: ArrowRightLeft }
          ]
        },
        {
          type: FormFieldType.Select,
          name: 'time',
          label: 'Кой час за пътуване би ви бил най-удобен?',
          rules: { required: 'Изберете час за пътуване' },
          placeholder: 'Изберете час…',
          className: 'w-full',
          hidden: value.transport.type !== 'organized' || value.transport.location == null,
          options: (TransportTime[value.transport.location!] ?? []).map(time => ({
            value: time,
            label: time
          }))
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
          name: 'payerType',
          label: `Кой ще плати ${[
            value.accomodation.type !== 'standalone' && 'настаняването',
            value.transport.type !== 'standalone' && 'транспорта'
          ]
            .filter(v => !!v)
            .join(' и ')}?`,
          rules: { required: 'Изберете кой ще плати' },
          options: [
            { value: 'self', label: 'Сам ще си платя', icon: User },
            ...(value.me.role === 'student' || value.me.role === 'teacher' || value.me.role === 'principal'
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
            value.payment.payerType == null ||
            (value.payment.payerType === 'school' && value.me.role === 'student'),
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
            value.payment.payerType == null ||
            value.payment.payerType === 'self' ||
            (value.payment.payerType === 'school' && value.me.role === 'student'),
          hiddenText:
            value.payment.payerType === 'school' && value.me.role === 'student'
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
    }
  ];
};
