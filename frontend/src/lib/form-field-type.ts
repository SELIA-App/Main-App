// Its own file so form.tsx exports only components (fast refresh).
export const FormFieldType = {
  Group: 'group',
  Text: 'text',
  Date: 'date',
  Birthday: 'birthday',
  Select: 'select',
  RadioCard: 'radio-card'
} as const;

export type FormFieldType = (typeof FormFieldType)[keyof typeof FormFieldType];
