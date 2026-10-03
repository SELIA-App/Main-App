import { getBirthdateRange } from '@/lib/datetime';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/ui/components/ui/form';
import { Input } from '@/ui/components/ui/input';
import type { Control, FieldPath, FieldValues, RegisterOptions } from 'react-hook-form';

type BirthdayFieldProps<T extends FieldValues> = {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  rules?: RegisterOptions<T, FieldPath<T>>;
  className?: string;
  disabled?: boolean;
  nonEditable?: boolean;
  description?: string;
  dataFieldName?: string;
  onChange?: () => void;
};

export function BirthdayField<T extends FieldValues>({
  control,
  name,
  label,
  rules,
  className,
  disabled,
  nonEditable,
  description,
  dataFieldName,
  onChange,
}: BirthdayFieldProps<T>) {
  const { min, max } = getBirthdateRange();
  const callerValidate = rules?.validate;
  const birthdayRules: RegisterOptions<T, FieldPath<T>> = {
    ...rules,
    validate: {
      ...(typeof callerValidate === 'function'
        ? { callerValidate }
        : callerValidate),
      birthdateRange: (value) => {
        if (value == null || value === '') return true;
        if (typeof value !== 'string') return true;
        const dateValue = value as string;
        if (dateValue > max) return 'Датата не може да е в бъдещето.';
        if (dateValue < min)
          return 'Рождената дата не може да е преди повече от 100 години.';
        return true;
      },
    },
  };

  return (
    <FormField
      control={control}
      name={name}
      rules={birthdayRules}
      disabled={disabled}
      render={({ field, fieldState }) => (
        <FormItem
          data-field-name={dataFieldName ?? name}
          data-invalid={fieldState.invalid ? 'true' : 'false'}
        >
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              {...field}
              type="date"
              value={field.value ?? ''}
              min={min}
              max={max}
              className={className}
              disabled={disabled || nonEditable}
              onChange={(event) => {
                field.onChange(event);
                onChange?.();
              }}
            />
          </FormControl>
          <FormMessage />
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </FormItem>
      )}
    />
  );
}
