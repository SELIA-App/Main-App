import type { UseFormReturn } from "react-hook-form";
import { Building2, School, User } from "lucide-react";
import { BENEFACTOR_LABELS } from "@/core/entities";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/ui/components/ui/form";
import { Input } from "@/ui/components/ui/input";
import { RadioCardGroup } from "@/ui/components/ui/radio-card-group";
import { needsInvoiceFields, type Values } from "../registrationForm";

export function BillingFields({ form }: { form: UseFormReturn<Values> }) {
  const benefactor = form.watch("benefactorType");
  const role = form.watch("participationRole");
  const isInvoicePayer = needsInvoiceFields(benefactor, role);
  // A student's school pays against the school already on the registration.
  const schoolPaysForStudent = benefactor === "school" && role === "student";

  return (
    <div className="grid gap-4">
      <FormField
        control={form.control}
        name="benefactorType"
        rules={{ required: "Изберете кой плаща" }}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Кой плаща</FormLabel>
            <FormControl>
              <RadioCardGroup
                value={field.value}
                onChange={(v) => {
                  field.onChange(v);
                  if (!needsInvoiceFields(v, role)) {
                    form.setValue("benefactorEik", "");
                    form.setValue("benefactorCompanyName", "");
                  }
                }}
                className="sm:grid-cols-3"
                options={[
                  { value: "personal", label: BENEFACTOR_LABELS.personal, icon: User },
                  { value: "school", label: BENEFACTOR_LABELS.school, icon: School },
                  {
                    value: "organization",
                    label: BENEFACTOR_LABELS.organization,
                    icon: Building2,
                  },
                ]}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {schoolPaysForStudent && (
        <p className="text-sm text-muted-foreground">
          Фактурата се издава на училището, което избрахте в стъпка „Профил“ —
          няма нужда да въвеждате нищо повече.
        </p>
      )}

      {isInvoicePayer && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="benefactorEik"
            rules={{
              validate: (v) =>
                !needsInvoiceFields(
                  form.getValues("benefactorType"),
                  form.getValues("participationRole"),
                ) ||
                !!v ||
                "ЕИК е задължителен",
            }}
            render={({ field }) => (
              <FormItem>
                <FormLabel>ЕИК</FormLabel>
                <FormControl>
                  <Input placeholder="напр. 123456789" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="benefactorCompanyName"
            rules={{
              validate: (v) =>
                !needsInvoiceFields(
                  form.getValues("benefactorType"),
                  form.getValues("participationRole"),
                ) ||
                !!v ||
                "Името на фирмата е задължително",
            }}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Име на фирма</FormLabel>
                <FormControl>
                  <Input placeholder="Фирма ООД" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      )}
    </div>
  );
}
