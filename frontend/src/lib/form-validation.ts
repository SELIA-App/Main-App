import type { FormField, FormFields } from './form';
import { FormFieldType } from './form-field-type';

/**
 * Checks the rules of the fields currently visible in a form group without
 * triggering React Hook Form's error messages. This is useful when an action
 * should be disabled until the active step is valid.
 */
export function areFormFieldsValid(fields: FormFields<any>, values: Record<string, any>): boolean {
  return fields.every(field => isFormFieldValid(field, values?.[field.name as string]));
}

function isFormFieldValid(field: FormField<any, any>, value: unknown): boolean {
  if (field.hidden || field.disabled) return true;

  if (field.type === FormFieldType.Group) {
    const groupValues = value as Record<string, any> | undefined;

    return field.fields.every(child =>
      // A layout-only group has no key in the form state. It receives the
      // same value object as its parent, while its real fields still resolve
      // from their own names within that object.
      isFormFieldValid(
        child,
        child.type === FormFieldType.Group && child.layoutOnly ? value : groupValues?.[child.name]
      )
    );
  }

  const rules = field.rules as any;
  if (rules == null) return true;

  const isEmpty = value == null || value === '';
  if (rules.required && isEmpty) return false;
  if (isEmpty) return true;

  const validationValue = value as string | number;
  const pattern = rules.pattern?.value ?? rules.pattern;
  if (pattern instanceof RegExp && !pattern.test(String(validationValue))) return false;

  if (!passesLengthRule(validationValue, rules.minLength, (length, limit) => length >= limit)) return false;
  if (!passesLengthRule(validationValue, rules.maxLength, (length, limit) => length <= limit)) return false;
  if (!passesValueRule(validationValue, rules.min, (current, limit) => current >= limit)) return false;
  if (!passesValueRule(validationValue, rules.max, (current, limit) => current <= limit)) return false;

  if (typeof rules.validate === 'function') {
    const result = rules.validate(value);
    return result !== false && typeof result !== 'string';
  }

  if (rules.validate != null)
    return Object.values(rules.validate).every(
      (validate: any) => {
        const result = validate(value);
        return result !== false && typeof result !== 'string';
      }
    );

  return true;
}

function passesLengthRule(
  value: string | number,
  rule: unknown,
  compare: (length: number, limit: number) => boolean
): boolean {
  const limit = (rule as any)?.value ?? rule;
  return typeof limit !== 'number' || compare(String(value).length, limit);
}

function passesValueRule(
  value: string | number,
  rule: unknown,
  compare: (current: string | number, limit: string | number) => boolean
): boolean {
  const limit = (rule as any)?.value ?? rule;
  if (typeof limit !== 'string' && typeof limit !== 'number') return true;

  const current = typeof value === 'number' && typeof limit === 'number' ? value : String(value);
  const boundary = typeof value === 'number' && typeof limit === 'number' ? limit : String(limit);
  return compare(current, boundary);
}
