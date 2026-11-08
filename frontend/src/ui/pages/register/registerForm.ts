import { labelRequired, labelsOfCategory } from "@/ui/lib/categoryLabels";
import { mainCategories } from "@/ui/lib/mainCategories";
import {
  TRANSPORT_ROUTE_LABELS,
  CYRILLIC_NAME_PATTERN,
  hasAtLeastTwoCyrillicLettersPerWord,
  PERSON_NAME_MAX_LENGTH,
  PERSON_NAME_MIN_LENGTH,
  PERSON_NAME_PATTERN,
  SINGLE_PERSON_NAME_MAX_LENGTH,
  missingProfileFields,
  type CategoryDto,
  type OrganizedTransportationType,
  type ParticipantGender,
  type ParticipantProfileDto,
  type SchoolCityDto,
  type SchoolDto,
  type SubcategoryDto,
  type TransportOptionGroupDto
} from '@/core/entities';
import { isOverAge } from '@/lib/datetime';
import type { FormFields, GroupFormField, SelectOption } from '@/lib/form';
import { FormFieldType } from '@/lib/form-field-type';
import type { UseQueryResult } from '@tanstack/react-query';
import { schoolOption } from '@/ui/lib/schoolOption';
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
  Mars,
  Road,
  School,
  ShieldUser,
  Unlink,
  User,
  Venus,
  Utensils
} from 'lucide-react';

export const RegistrationRole = ['student', 'teacher', 'director', 'parent', 'chaperone', 'driver'] as const;

export const ShirtSize = ['xs', 's', 'm', 'l', 'xl', 'xxl'] as const;

const createPersonNameLengthRules = (maxLength: number, maxMessage: string) => ({
  minLength: {
    value: PERSON_NAME_MIN_LENGTH,
    message: 'Името трябва да съдържа поне 2 символа.'
  },
  maxLength: {
    value: maxLength,
    message: maxMessage
  },
  validate: {
    trimmedLength: (value: string) => {
      const length = value.trim().length;
      if (length < PERSON_NAME_MIN_LENGTH) return 'Името трябва да съдържа поне 2 символа.';
      if (length > maxLength) return maxMessage;
      return true;
    },
    letters: (value: string) =>
      hasAtLeastTwoCyrillicLettersPerWord(value) ||
      'Всяка част от името трябва да съдържа поне 2 букви.'
  }
});

const PERSON_NAME_LENGTH_RULES = createPersonNameLengthRules(
  PERSON_NAME_MAX_LENGTH,
  'Името не може да надвишава 128 символа.'
);
const SINGLE_PERSON_NAME_LENGTH_RULES = createPersonNameLengthRules(
  SINGLE_PERSON_NAME_MAX_LENGTH,
  'Името не може да надвишава 32 символа.'
);
export const ShirtGender = ['male', 'female'] as const;

export const ChaperoneType = ['standalone', 'teacher', 'parent', 'other'] as const;

export const AccommodationType = ['personal', 'organized'] as const;
export const FoodType = ['omnivore', 'vegetarian'] as const;

export const TransportType = ['personal', 'organized'] as const;
export const TransportLocation = ['sofia', 'plovdiv'] as const;

const BULGARIAN_PHONE_PATTERN = /^(?:08\d{8}|098\d{7})$/;
export const COMPANY_EIK_PATTERN = /^(?:\d{9}|\d{13})$/;
const VAT_NUMBER_PATTERN = /^(?:BG)?\d{9,10}$/i;
const CYRILLIC_LETTER_PATTERN = /[А-Яа-яЁёЍѝ]/;
const CYRILLIC_INVOICE_TEXT_PATTERN = /^[А-Яа-яЁёЍѝ0-9№.,;:()'’"\-–/\\\s]+$/;

const invoiceTextRules = (
  requiredMessage: string,
  minLength: number,
  maxLength: number,
  pattern = CYRILLIC_INVOICE_TEXT_PATTERN,
  patternMessage = 'Използвайте само кирилица, цифри и стандартни символи.'
) => ({
  required: requiredMessage,
  maxLength: {
    value: maxLength,
    message: `Полето не може да надвишава ${maxLength} символа.`
  },
  validate: {
    trimmedLength: (value: string) => {
      const length = value.trim().length;
      if (length < minLength) return `Полето трябва да съдържа поне ${minLength} символа.`;
      if (length > maxLength) return `Полето не може да надвишава ${maxLength} символа.`;
      return true;
    },
    characters: (value: string) => {
      const trimmedValue = value.trim();
      return (
        (trimmedValue.length === 0 ||
          (CYRILLIC_LETTER_PATTERN.test(trimmedValue) && pattern.test(trimmedValue))) ||
        patternMessage
      );
    }
  }
});

const MOL_RULES = invoiceTextRules(
  'Въведете МОЛ',
  2,
  128,
  PERSON_NAME_PATTERN,
  'Използвайте само кирилица, единични интервали, тирета или апострофи.'
);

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

export function isGradeGroupEquivalent(
  grade: number,
  previousSubcategories: SubcategoryDto[],
  nextSubcategories: SubcategoryDto[]
): boolean {
  const previousGroup = resolveSubcategory(grade, previousSubcategories);
  const nextGroup = resolveSubcategory(grade, nextSubcategories);

  return (
    previousGroup != null &&
    nextGroup != null &&
    previousGroup.minGrade === nextGroup.minGrade &&
    previousGroup.maxGrade === nextGroup.maxGrade
  );
}

export type PaymentFormValue = {
  payerType?: (typeof PayerType)[number];
  grantSource?: string;
  transactionType?: (typeof TransactionType)[number];

  invoiceDetails: {
    eik?: string;
    name?: string;
    address?: string;
    vat?: string;
    mol?: string;
  };
};

export type RegistrationFormValue = {
  profile: {
    name: {
      first?: string;
      middle?: string;
      last?: string;
    };
    birthdate?: string;
    gender?: ParticipantGender;
  };
  me: {
    city?: string;
    role?: (typeof RegistrationRole)[number];
    teacherSubject?: string;
    school?: string;
    category?: string;
    categoryLabel?: string;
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
  accommodation: {
    type?: (typeof AccommodationType)[number];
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
    accommodation: PaymentFormValue;
    transport: PaymentFormValue;
  };
};

export type RegistrationFormStep = keyof RegistrationFormValue;

export const getRegistrationFormFields = (
  value: RegistrationFormValue,
  profile: ParticipantProfileDto | null,
  cities: UseQueryResult<NoInfer<SchoolCityDto[]>, Error>,
  schools: UseQueryResult<NoInfer<SchoolDto[]>, Error>,
  categories: UseQueryResult<NoInfer<CategoryDto[]>, Error>,
  subcategories: UseQueryResult<NoInfer<SubcategoryDto[]>, Error>,
  transportOptions: TransportOptionGroupDto[] = []
): FormFields<RegistrationFormValue> => {
  // The profile step is shown only when something is missing (empty strings
  // count as missing). Fields already on file are shown but locked: the
  // backend fills in only the empty ones and refuses changes to the rest.
  const missing = missingProfileFields(profile);

  let birthdate = new Date();
  try {
    if (profile?.birthdate != null && !missing.has('birthdate'))
      birthdate = new Date(profile.birthdate);
    else if (value.profile.birthdate)
      birthdate = new Date(value.profile.birthdate);
  } catch {}

  const isParticipantOver18 = isOverAge(birthdate, 18);
  const isParticipantOver20 = isOverAge(birthdate, 20);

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
              label: `${grade}. клас (група: ${sub.name})`
            };
          }
        )
      )
      .sort((a, b) => Number(a.value) - Number(b.value)) ?? [];

  const getPaymentFormGroup = (
    name: 'all' | 'accommodation' | 'transport',
    subject: string,
    hidden: boolean = false
  ): GroupFormField<PaymentFormValue, 'all' | 'accommodation' | 'transport'> => {
    const paymentValue = value.payment[name];

    return {
      type: FormFieldType.Group,
      name,
      label: `Плащане на ${subject}`,
      className: `registration-payment-section grid gap-4 sm:grid-cols-1${name === 'transport' ? ' registration-payment-section--transport' : ''}`,
      hidden,
      fields: [
        {
          type: FormFieldType.RadioCard,
          name: 'payerType',
          label: 'Кой ще заплати?',
          rules: { required: 'Изберете кой ще заплати' },
          options: [
            { value: 'self', label: 'Сам ще си платя', icon: User },
            ...(value.me.role === 'student'
              ? ([
                  { value: 'school', label: 'Училището ще заплати', icon: School },
                  { value: 'grant', label: 'Със стипендия', icon: CircleStar }
                ] as const)
              : value.me.role === 'teacher' || value.me.role === 'director'
                ? ([{ value: 'school', label: 'Училището ще заплати', icon: School }] as const)
                : []),
            { value: 'company', label: 'Фирма, чрез фактура', icon: Building2 }
          ]
        },
        {
          type: FormFieldType.RadioCard,
          name: 'transactionType',
          label: 'Как ще заплатите?',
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
          type: FormFieldType.Text,
          name: 'grantSource',
          label: 'Откъде е взета стипендията?',
          placeholder: 'Въведете източника на стипендията…',
          className: 'w-full',
          rules: {
            required: 'Въведете откъде е взета стипендията',
            minLength: {
              value: 2,
              message: 'Източникът на стипендията трябва да съдържа поне 2 символа.'
            },
            maxLength: {
              value: 128,
              message: 'Източникът на стипендията не може да надвишава 128 символа.'
            },
            validate: value => {
              const length = value?.trim().length ?? 0;
              if (length < 2) return 'Източникът на стипендията трябва да съдържа поне 2 символа.';
              if (length > 128) return 'Източникът на стипендията не може да надвишава 128 символа.';
              if ((value.match(/[А-Яа-яЁёЍѝ]/g) ?? []).length < 2) {
                return 'Източникът на стипендията трябва да съдържа поне 2 букви на кирилица.';
              }
              return true;
            },
            pattern: {
              value: /^[А-Яа-яЁёЍѝ'’\-\s0-9]+$/,
              message: 'Източникът на стипендията трябва да бъде изписан на кирилица и може да съдържа цифри и тирета.'
            }
          },
          hidden: paymentValue.payerType !== 'grant'
        },
        {
          type: FormFieldType.Group,
          name: 'invoiceDetails',
          label: 'Данни за фактура',
          className: 'registration-invoice-fields grid gap-4 sm:grid-cols-1',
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
              name: 'eik',
              label: 'ЕИК',
              rules: {
                required: 'Въведете ЕИК',
                maxLength: {
                  value: 13,
                  message: 'ЕИК не може да надвишава 13 цифри.'
                },
                validate: (value: string) =>
                  COMPANY_EIK_PATTERN.test(value.trim()) || 'ЕИК трябва да съдържа точно 9 или 13 цифри.'
              },
              placeholder: 'ЕИК…'
            },
            {
              type: FormFieldType.Text,
              name: 'name',
              label: 'Име на фирма/училище',
              rules: invoiceTextRules('Въведете име на фирма/училище', 2, 128),
              placeholder: 'Име…'
            },
            {
              type: FormFieldType.Text,
              name: 'address',
              label: 'Адрес на фирма/училище',
              rules: invoiceTextRules('Въведете адрес на фирма/училище', 3, 256),
              placeholder: 'Адрес…'
            },
            {
              type: FormFieldType.Text,
              name: 'mol',
              label: 'МОЛ',
              rules: {
                ...MOL_RULES,
                validate: {
                  ...MOL_RULES.validate,
                  letters: (value: string) =>
                    hasAtLeastTwoCyrillicLettersPerWord(value) ||
                    'Всяка част от името трябва да съдържа поне 2 букви.'
                }
              },
              placeholder: 'МОЛ…'
            },
            {
              type: FormFieldType.Text,
              name: 'vat',
              label: 'Номер по ДДС',
              rules: {
                maxLength: {
                  value: 12,
                  message: 'Номерът по ДДС не може да надвишава 12 символа.'
                },
                validate: (value: string | undefined) => {
                  const vat = value?.trim() ?? '';
                  return (
                    vat.length === 0 ||
                    VAT_NUMBER_PATTERN.test(vat) ||
                    'Номерът по ДДС трябва да съдържа 9 или 10 цифри, по избор с префикс BG.'
                  );
                }
              },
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
      label: 'Профил',
      name: 'profile',
      className: 'registration-profile-fields mx-auto grid w-full max-w-3xl gap-5 sm:grid-cols-2',
      hidden: missing.size === 0,
      fields: [
        {
          type: FormFieldType.Group,
          name: 'name',
          className: 'registration-name-fields grid items-start gap-5 pb-4 sm:col-span-2 sm:grid-cols-1',
          fields: [
            {
              type: FormFieldType.Text,
              label: 'Собствено име',
              name: 'first',
              disabled: !missing.has('givenName'),
              rules: {
                ...SINGLE_PERSON_NAME_LENGTH_RULES,
                required: 'Въведете вашето собствено име на кирилица',
                pattern: {
                  value: PERSON_NAME_PATTERN,
                  message:
                    'Използвайте само кирилица, единични интервали, тирета или апострофи.'
                }
              },
              placeholder: 'Мария'
            },
            {
              type: FormFieldType.Text,
              label: 'Бащино име',
              name: 'middle',
              disabled: !missing.has('middleName'),
              rules: {
                ...SINGLE_PERSON_NAME_LENGTH_RULES,
                required: 'Въведете вашето бащино име на кирилица',
                pattern: {
                  value: PERSON_NAME_PATTERN,
                  message:
                    'Използвайте само кирилица, единични интервали, тирета или апострофи.'
                }
              },
              placeholder: 'Димитрова'
            },
            {
              type: FormFieldType.Text,
              label: 'Фамилия',
              name: 'last',
              disabled: !missing.has('familyName'),
              rules: {
                ...SINGLE_PERSON_NAME_LENGTH_RULES,
                required: 'Въведете вашата фамилия на кирилица',
                pattern: {
                  value: PERSON_NAME_PATTERN,
                  message:
                    'Използвайте само кирилица, единични интервали, тирета или апострофи.'
                }
              },
              placeholder: 'Карапеева'
            }
          ]
        },
        {
          type: FormFieldType.Birthday,
          name: 'birthdate',
          disabled: !missing.has('birthdate'),
          className: 'w-full',
          label: 'Рожденна дата',
          rules: {
            required: 'Въведете вашата рожденна дата'
          },
          dependentFields: ['me.role']
        },
        {
          type: FormFieldType.RadioCard,
          name: 'gender',
          disabled: !missing.has('gender'),
          className: 'grid grid-cols-2 gap-2',
          label: 'Пол',
          rules: { required: 'Изберете пол' },
          options: [
            { value: 'male', label: 'Мъж', icon: Mars },
            { value: 'female', label: 'Жена', icon: Venus }
          ]
        }
      ]
    },
    {
      type: FormFieldType.Group,
      label: 'Участие',
      name: 'me',
      className: 'registration-participation-fields grid gap-4 sm:grid-cols-1',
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
          type: FormFieldType.RadioCard,
          name: 'role',
          label: 'Роля',
          rules: { required: 'Изберете роля' },
          collapseAfterSelection: true,
          options: [
            ...(!isParticipantOver20 ? [{ label: 'Ученик', value: 'student', icon: GraduationCap }] as const : []),
            ...(isParticipantOver18
              ? ([
                  { label: 'Учител', value: 'teacher', icon: GraduationCap },
                  { label: 'Директор', value: 'director', icon: Landmark },
                  { label: 'Родител', value: 'parent', icon: HandHeart },
                  { label: 'Придружител', value: 'chaperone', icon: ShieldUser },
                  { label: 'Шофьор на групата', value: 'driver', icon: Bus }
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
          placeholder: cities.isLoading ? 'Зареждане…' : 'Изберете училище…',
          searchPlaceholder: 'Търсене на училище…',
          options: (schools.data ?? []).map(school => schoolOption(school))
        },
        {
          type: FormFieldType.Text,
          name: 'teacherSubject',
          label: 'По какво преподавате?',
          rules: {
            required: 'Въведете предмета, по който преподавате',
            minLength: {
              value: 2,
              message: 'Предметът трябва да съдържа поне 2 символа.'
            },
            maxLength: {
              value: 128,
              message: 'Предметът не може да надвишава 128 символа.'
            },
            pattern: {
              value: CYRILLIC_NAME_PATTERN,
              message: 'Предметът трябва да бъде изписан на кирилица.'
            },
            validate: {
              trimmedLength: (subject: string) => {
                const length = subject.trim().length;
                if (length < 2) return 'Предметът трябва да съдържа поне 2 символа.';
                if (length > 128) return 'Предметът не може да надвишава 128 символа.';
                return true;
              }
            }
          },
          hidden: value.me.role !== 'teacher',
          placeholder: 'Например: Математика'
        },
        {
          type: FormFieldType.Select,
          name: 'category',
          label: 'Категория',
          rules: { required: 'Изберете категория' },
          hidden: value.me.role !== 'student',
          className: 'w-full',
          placeholder: categories.isLoading ? 'Зареждане…' : 'Изберете категория…',
          options: mainCategories(categories.data ?? []).map(c => ({
            value: c.id,
            label: c.name
          }))
        },
        {
          type: FormFieldType.Select,
          name: 'categoryLabel',
          label: 'Етикет',
          rules: {
            required: 'Изберете етикет',
            // A choice left in a saved draft may belong to another category.
            validate: (label: string) =>
              labelsOfCategory(categories.data ?? [], value.me.category).some(l => l.id === label) ||
              'Изберете етикет'
          },
          // Only when the chosen category has labels, and then required.
          hidden: value.me.role !== 'student' || !labelRequired(categories.data ?? [], value.me.category),
          className: 'w-full',
          placeholder: 'Изберете етикет…',
          options: labelsOfCategory(categories.data ?? [], value.me.category).map(l => ({
            value: l.id,
            label: l.name
          }))
        },
        {
          type: FormFieldType.Select,
          name: 'grade',
          label: 'Клас',
          rules: { required: 'Изберете клас' },
          hidden: value.me.role !== 'student',
          className: 'w-full',
          placeholder: subcategories.isLoading ? 'Зареждане…' : 'Изберете клас…',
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
              label: 'Размер тениска',
              className: 'w-full',
              rules: { required: 'Изберете размер на тениска' },
              placeholder: 'Изберете размер на тениска…',
              options: ShirtSize.map(s => ({ value: s, label: s.toUpperCase() }))
            },
            {
              type: FormFieldType.Select,
              name: 'gender',
              label: 'Вид тениска',
              className: 'w-full',
              rules: { required: 'Изберете вид тениска' },
              placeholder: 'Изберете вид тениска…',
              options: [
                { value: 'male', label: 'Мъжка' },
                { value: 'female', label: 'Дамска' }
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
      // The two layout-only groups retain the chaperone value path while giving
      // the parent and companion details their own visual containers.
      fields: [
        {
          type: FormFieldType.Group,
          name: 'parentDetails',
          label: 'Данни за родител',
          layoutOnly: true,
          className: 'registration-chaperone-section registration-chaperone-section--parent grid',
          fields: [
            {
              type: FormFieldType.Text,
              name: 'parentName',
              label: 'Име на ваш родител',
              rules: {
                ...PERSON_NAME_LENGTH_RULES,
                required: 'Въведете името на ваш родител',
                pattern: {
                  value: PERSON_NAME_PATTERN,
                  message:
                    'Използвайте само кирилица, единични интервали, тирета или апострофи.'
                }
              },
              placeholder: 'Името на ваш родител…'
            },
            {
              type: FormFieldType.Text,
              name: 'parentPhoneNumber',
              label: 'Телефон на ваш родител',
              rules: {
                required: 'Въведете телефонния номер на ваш родител',
                pattern: {
                  value: BULGARIAN_PHONE_PATTERN,
                  message: 'Телефонът трябва да започва с 08 или 098 и да съдържа общо 10 цифри.'
                }
              },
              placeholder: 'Телефонния номер на ваш родител…'
            }
          ]
        },
        {
          type: FormFieldType.Group,
          name: 'chaperoneDetails',
          label: 'Придружител',
          layoutOnly: true,
          className: 'registration-chaperone-section registration-chaperone-section--companion grid',
          fields: [
            {
              type: FormFieldType.RadioCard,
              name: 'type',
              label: 'Кой ще ви придружава?',
              rules: { required: 'Изберете вид придружител' },
              collapseAfterSelection: true,
              options: [
                ...(isParticipantOver18
                  ? ([{ value: 'standalone', label: 'Ще бъда сам', icon: User }] as const)
                  : []),
                { value: 'teacher', label: 'Учител', icon: GraduationCap },
                { value: 'parent', label: 'Родител', icon: HandHeart },
                { value: 'other', label: 'Друг придружител', icon: ShieldUser }
              ]
            },
            {
              type: FormFieldType.Text,
              name: 'name',
              label: value.chaperone.type === 'teacher' ? 'Име на учителя' : 'Име на придружителя',
              rules: {
                ...PERSON_NAME_LENGTH_RULES,
                required: 'Въведете името на вашия придружител',
                pattern: {
                  value: PERSON_NAME_PATTERN,
                  message:
                    'Използвайте само кирилица, единични интервали, тирета или апострофи.'
                }
              },
              hidden:
                value.chaperone.type == null ||
                value.chaperone.type === 'standalone' ||
                value.chaperone.type === 'parent',
              placeholder:
                value.chaperone.type === 'teacher' ? 'Името на вашия учител…' : 'Името на вашия придружител…'
            },
            {
              type: FormFieldType.Text,
              name: 'phoneNumber',
              label: value.chaperone.type === 'teacher' ? 'Телефон на учителя' : 'Телефон на придружителя',
              rules: {
                required: 'Въведете телефонния номер на вашия придружител',
                pattern: {
                  value: BULGARIAN_PHONE_PATTERN,
                  message: 'Телефонът трябва да започва с 08 или 098 и да съдържа общо 10 цифри.'
                }
              },
              hidden:
                value.chaperone.type == null ||
                value.chaperone.type === 'standalone' ||
                value.chaperone.type === 'parent',
              placeholder:
                value.chaperone.type === 'teacher'
                  ? 'Телефонния номер на вашия учител…'
                  : 'Телефонния номер на вашия придружител…'
            }
          ]
        }
      ] as unknown as FormFields<RegistrationFormValue['chaperone']>
    },
    {
      type: FormFieldType.Group,
      label: 'Настаняване',
      name: 'accommodation',
      className: 'grid gap-4 sm:grid-cols-1',
      fields: [
        {
          type: FormFieldType.RadioCard,
          name: 'type',
          label: 'Какъв вид настаняване ще използвате?',
          rules: { required: 'Изберете вид настаняване' },
          options: [
            { value: 'organized', label: 'Хотел (организиран ОТ НАС)', icon: Bed },
            { value: 'personal', label: 'Собствено', icon: House }
          ]
        },
        {
          type: FormFieldType.RadioCard,
          name: 'food',
          label: 'Какво бихте яли?',
          rules: { required: 'Изберете вид храна' },
          hidden: value.accommodation.type !== 'organized',
          options: [
            { value: 'omnivore', label: 'Всичко', icon: Utensils },
            { value: 'vegetarian', label: 'Вегетарианско', icon: Leaf }
          ]
        }
      ]
    },
    {
      type: FormFieldType.Group,
      label: 'Транспорт',
      name: 'transport',
      className: 'grid gap-4 sm:grid-cols-1',
      hidden: value.me.role === 'driver',
      fields: [
        {
          type: FormFieldType.RadioCard,
          name: 'type',
          label: 'Какъв вид транспорт ще използвате?',
          rules: { required: 'Изберете вид транспорт' },
          options: [
            { value: 'organized', label: 'Организиран ОТ НАС', icon: Bus },
            { value: 'personal', label: 'Собствен', icon: Road }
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
      className: 'grid gap-4 sm:grid-cols-1 space-y-4',
      hidden: value.accommodation.type === 'personal' && value.transport.type === 'personal',
      fields: [
        {
          type: FormFieldType.RadioCard,
          name: 'type',
          label: 'Как ще заплатите настаняването и транспорта?',
          rules: { required: 'Изберете начин на заплащане' },
          hidden: value.accommodation.type !== 'organized' || value.transport.type !== 'organized',
          options: [
            { value: 'unified', label: 'Заедно', icon: Link },
            { value: 'separate', label: 'Поотделно', icon: Unlink }
          ]
        },
        ...(value.accommodation.type === 'organized' &&
        value.transport.type === 'organized' &&
        value.payment.type === 'separate'
          ? ([
              getPaymentFormGroup('accommodation', 'настаняването'),
              getPaymentFormGroup('transport', 'транспорта')
            ] as const)
          : ([
              value.accommodation.type === 'organized' && value.transport.type === 'organized'
                ? getPaymentFormGroup('all', 'настаняването и транспорта', value.payment.type == null)
                : value.accommodation.type === 'organized'
                  ? getPaymentFormGroup('accommodation', 'настаняването')
                  : getPaymentFormGroup('transport', 'транспорта')
            ] as const))
      ]
    }
  ];
};
