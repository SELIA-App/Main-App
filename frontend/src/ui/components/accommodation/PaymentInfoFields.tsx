import type { Control } from "react-hook-form";
import { useWatch } from "react-hook-form";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/ui/components/ui/form";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { PAYER_LABELS, TRANSACTION_LABELS } from "./labels";
import {
  visibleFields,
  type PaymentInfoValues,
  type PaymentSection,
  type PaymentValues,
} from "./paymentForm";

const SECTION_TITLES: Record<PaymentSection, string> = {
  all: "Плащане (настаняване и транспорт)",
  accommodation: "Плащане на настаняване",
  transport: "Плащане на транспорт",
};

const INVOICE_FIELDS = [
  ["name", "Фирма / училище"],
  ["eik", "ЕИК"],
  ["vat", "ДДС №"],
  ["mol", "МОЛ"],
  ["address", "Адрес"],
] as const;

function SelectField({
  control,
  name,
  label,
  options,
}: {
  control: Control<{ payment: PaymentValues }>;
  name: `payment.${PaymentSection}.${"payerType" | "transactionType"}`;
  label: string;
  options: Record<string, string>;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <Select value={field.value} onValueChange={field.onChange}>
            <FormControl>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Изберете…" />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {Object.entries(options).map(([v, text]) => (
                <SelectItem key={v} value={v}>
                  {text}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function TextField({
  control,
  name,
  label,
  className,
}: {
  control: Control<{ payment: PaymentValues }>;
  name: `payment.${PaymentSection}.${Exclude<keyof PaymentInfoValues, "payerType" | "transactionType">}`;
  label: string;
  className?: string;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input {...field} value={field.value ?? ""} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function PaymentSectionFields({
  control,
  section,
  isStudent,
}: {
  control: Control<{ payment: PaymentValues }>;
  section: PaymentSection;
  isStudent: boolean;
}) {
  const payerType = useWatch({ control, name: `payment.${section}.payerType` }) ?? "";
  const visible = visibleFields(payerType, isStudent);

  return (
    <fieldset className="space-y-4 border-t border-border pt-4">
      <legend className="text-sm font-semibold">{SECTION_TITLES[section]}</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          control={control}
          name={`payment.${section}.payerType`}
          label="Кой плаща"
          options={PAYER_LABELS}
        />
        {visible.transactionType ? (
          <SelectField
            control={control}
            name={`payment.${section}.transactionType`}
            label="Метод на плащане"
            options={TRANSACTION_LABELS}
          />
        ) : null}
        {visible.grantSource ? (
          <TextField
            control={control}
            name={`payment.${section}.grantSource`}
            label="Източник на стипендията"
          />
        ) : null}
        {visible.invoice
          ? INVOICE_FIELDS.map(([field, label]) => (
              <TextField
                key={field}
                control={control}
                name={`payment.${section}.${field}`}
                label={label}
                className={field === "name" || field === "address" ? "sm:col-span-2" : undefined}
              />
            ))
          : null}
      </div>
    </fieldset>
  );
}

/** Payer, method, grant source and invoice details for each answered section. */
export function PaymentInfoFields({
  control,
  sections,
  isStudent,
}: {
  control: Control<{ payment: PaymentValues }>;
  sections: PaymentSection[];
  isStudent: boolean;
}) {
  if (sections.length === 0) return null;
  return (
    <>
      {sections.map((section) => (
        <PaymentSectionFields
          key={section}
          control={control}
          section={section}
          isStudent={isStudent}
        />
      ))}
    </>
  );
}
