import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/components/ui/select';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '../ui/components/ui/form';
import type { RegisterOptions, UseFormReturn } from 'react-hook-form';
import { RadioCardGroup } from '@/ui/components/ui/radio-card-group';
import { Combobox } from '@/ui/components/ui/combobox';
import { BirthdayField } from '@/ui/components/BirthdayField';
import { Input } from '@/ui/components/ui/input';
import type { ComponentType } from 'react';

/**
 * Select fields with more options than this render as the virtualized,
 * searchable combobox: a plain select mounts every option and slows down.
 */
const LONG_SELECT_OPTIONS = 50;

export const FormFieldType = {
  Group: 'group',
  Text: 'text',
  Date: 'date',
  Birthday: 'birthday',
  Select: 'select',
  RadioCard: 'radio-card'
} as const;

export type FormFieldType = (typeof FormFieldType)[keyof typeof FormFieldType];

type BaseFormField<Name = string> = {
  label?: string;
  name: Name;
  rules?: RegisterOptions<any>;
  disabled?: boolean;
  hidden?: boolean;
  hiddenText?: string;
  className?: string;
  dependentFields?: string[];
};

export type FormFields<T extends Record<string, any> = any> = {
  [K in keyof T]-?: FormField<T[K], K>;
}[keyof T][];

export type GroupFormField<T extends Record<string, any> = any, Name = string> = BaseFormField<Name> & {
  type: (typeof FormFieldType)['Group'];
  /** A visual sub-group that keeps its children at the current form path. */
  layoutOnly?: boolean;
  fields: FormFields<T>;
};

export type TextFormField<Name = string> = BaseFormField<Name> & {
  type: (typeof FormFieldType)['Text'];
  placeholder?: string;
};

export type DateFormField<Name = string> = BaseFormField<Name> & {
  type: (typeof FormFieldType)['Date'];
  placeholder?: string;
};

export type BirthdayFormField<Name = string> = BaseFormField<Name> & {
  type: (typeof FormFieldType)['Birthday'];
  label: string;
};

export type SelectOption<T = any> = {
  label: string;
  value: T;
  /** Combobox only: chip shown next to the label. */
  badge?: string;
  /** Combobox only: extra text the search matches. */
  keywords?: string[];
};

export type SelectFormField<T = any, Name = string> = BaseFormField<Name> & {
  type: (typeof FormFieldType)['Select'];
  isCombobox?: boolean;
  searchPlaceholder?: string;
  placeholder?: string;
  options: SelectOption<T>[];
};

export type RadioCardOption<T = any> = {
  label: string;
  value: T;
  description?: string;
  icon?: ComponentType<{ className?: string }>;
};

export type RadioCardFormField<T = any, Name = string> = BaseFormField<Name> & {
  type: (typeof FormFieldType)['RadioCard'];
  collapseAfterSelection?: boolean;
  options: RadioCardOption<T>[];
};

export type FormField<T = any, Name = string> =
  | (T extends Record<string, any> ? GroupFormField<T, Name> : never)
  | (T extends string ? TextFormField<Name> : never)
  | (T extends string ? DateFormField<Name> : never)
  | (T extends string ? BirthdayFormField<Name> : never)
  | SelectFormField<T, Name>
  | RadioCardFormField<T, Name>;

export function FormFields<T extends Record<string, any>>({
  fields,
  form,
  parentName,
  floatingTextLabels = false
}: {
  fields: FormFields<T>;
  form: UseFormReturn<T, any, T>;
  parentName?: string;
  floatingTextLabels?: boolean;
}) {
  return fields.map(field => (
    <FormFromField
      key={field.name as string}
      field={field}
      form={form as any}
      parentName={parentName}
      floatingTextLabels={floatingTextLabels}
    />
  ));
}

export function FormFromField<T extends Record<string, any>>({
  field,
  form,
  parentName,
  displayGroupLabel,
  floatingTextLabels = false
}: {
  field: FormField<T, any>;
  form: UseFormReturn<T, any, T>;
  parentName?: string;
  displayGroupLabel?: boolean;
  floatingTextLabels?: boolean;
}) {
  const clearDependentFields = (field: FormField) => {
    for (const f of field.dependentFields ?? [])
      form.resetField(f as any, {
        keepDirty: false,
        keepTouched: false,
        keepError: false
      });
  };

  if (field.hidden)
    return field.hiddenText == null ? (
      <></>
    ) : (
      <p className='text-sm text-muted-foreground'>{field.hiddenText}</p>
    );

  const name = parentName == null ? field.name : `${parentName}.${field.name}`;

  if (field.type === FormFieldType.Group)
    return (
      <div className={field.className}>
        {field.label && displayGroupLabel !== false && <p>{field.label}</p>}

        <FormFields
          fields={field.fields}
          form={form as any}
          parentName={field.layoutOnly ? parentName : name}
          floatingTextLabels={floatingTextLabels}
        />
      </div>
    );

  if (field.type === FormFieldType.Birthday)
    return (
      <BirthdayField
        control={form.control}
        name={name}
        label={field.label}
        rules={field.rules as any}
        className={field.className}
        disabled={field.disabled}
        dataFieldName={String(field.name)}
        onChange={() => clearDependentFields(field)}
      />
    );

  return (
    <FormField
      control={form.control}
      name={name}
      rules={field.rules as any}
      disabled={field.disabled}
      render={({ field: f, fieldState }) => {
        const floatingTextLabel = floatingTextLabels && field.type === FormFieldType.Text && Boolean(field.label);
        const textInputClassName = [field.className, floatingTextLabel && 'registration-floating-text-control']
          .filter(Boolean)
          .join(' ');

        return (
        <FormItem
          className={floatingTextLabel ? 'registration-floating-text-field' : undefined}
          data-field-name={String(field.name)}
          data-invalid={fieldState.invalid ? 'true' : 'false'}
          data-filled={floatingTextLabel ? (f.value != null && f.value !== '' ? 'true' : 'false') : undefined}
        >
          {field.label && (
            <FormLabel className={floatingTextLabel ? 'registration-floating-text-label' : undefined}>
              {field.label}
            </FormLabel>
          )}

          {field.type === FormFieldType.Date ? (
            <FormControl>
              <Input
                placeholder={field.placeholder}
                {...f}
                value={f.value ?? ''}
                type='date'
                max={field.rules?.max as string}
                className={field.className}
                onChange={e => (f.onChange(e), clearDependentFields(field))}
              />
            </FormControl>
          ) : field.type === FormFieldType.Text ? (
            <FormControl>
              <Input
                placeholder={floatingTextLabel ? '' : field.placeholder}
                {...f}
                value={f.value ?? ''}
                className={textInputClassName}
                onChange={e => (f.onChange(e), clearDependentFields(field))}
              />
            </FormControl>
          ) : field.type === FormFieldType.Select ? (
            field.isCombobox || field.options.length > LONG_SELECT_OPTIONS ? (
              <FormControl>
                <Combobox
                  value={f.value ?? ''}
                  disabled={f.disabled}
                  onChange={v => (f.onChange(v), clearDependentFields(field))}
                  placeholder={field.placeholder}
                  searchPlaceholder={field.searchPlaceholder}
                  options={field.options as any}
                  className={field.className}
                  popoverClassName={floatingTextLabels ? 'registration-combobox-content' : undefined}
                />
              </FormControl>
            ) : (
              <Select
                value={f.value ?? ''}
                disabled={f.disabled}
                onValueChange={v => (f.onChange(v), clearDependentFields(field))}
              >
                <FormControl>
                  <SelectTrigger className={field.className}>
                    <SelectValue placeholder={field.placeholder} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent
                  position='popper'
                  align='start'
                  className={floatingTextLabels ? 'registration-select-content' : undefined}
                >
                  {field.options.map(({ label, value }) => (
                    <SelectItem key={value as any} value={value as any}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )
          ) : field.type === FormFieldType.RadioCard ? (
            field.collapseAfterSelection && f.value != null && f.value !== '' ? (
              <Select
                value={f.value}
                disabled={f.disabled}
                onValueChange={v => (f.onChange(v), clearDependentFields(field))}
              >
                <FormControl>
                  <SelectTrigger className={field.className}>
                    <SelectValue placeholder={field.label ?? 'Изберете…'} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent
                  position='popper'
                  align='start'
                  className={floatingTextLabels ? 'registration-select-content' : undefined}
                >
                  {field.options.map(({ label, value }) => (
                    <SelectItem key={value as any} value={value as any}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <FormControl>
                <RadioCardGroup
                  value={f.value ?? ''}
                  disabled={f.disabled}
                  onChange={v => (f.onChange(v), clearDependentFields(field))}
                  className={field.className}
                  options={field.options as any}
                />
              </FormControl>
            )
          ) : null}
          <FormMessage />
        </FormItem>
        );
      }}
    />
  );
}
