import type { UseFormReturn } from "react-hook-form";
import { Bed, Bus, Car, Home } from "lucide-react";
import {
  ACCOMMODATION_LABELS,
  DIET_LABELS,
  TRANSPORTATION_LABELS,
  TSHIRT_SIZES,
} from "@/core/entities";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/ui/components/ui/form";
import { Input } from "@/ui/components/ui/input";
import { RadioCardGroup } from "@/ui/components/ui/radio-card-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import type { Values } from "../registrationForm";

export function LogisticsFields({ form }: { form: UseFormReturn<Values> }) {
  const accommodation = form.watch("accommodationType");
  const isHotel = accommodation === "organized";

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField
        control={form.control}
        name="tshirtSize"
        rules={{ required: "Изберете размер" }}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Тениска</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Изберете размер…" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {TSHIRT_SIZES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s.toUpperCase()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="accommodationType"
        rules={{ required: "Изберете настаняване" }}
        render={({ field }) => (
          <FormItem className="sm:col-span-2">
            <FormLabel>Настаняване</FormLabel>
            <FormControl>
              <RadioCardGroup
                value={field.value}
                onChange={(v) => {
                  field.onChange(v);
                  if (v !== "organized") form.setValue("diet", "");
                }}
                options={[
                  {
                    value: "personal",
                    label: ACCOMMODATION_LABELS.personal,
                    icon: Home,
                  },
                  {
                    value: "organized",
                    label: ACCOMMODATION_LABELS.organized,
                    icon: Bed,
                  },
                ]}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="transportationType"
        rules={{ required: "Изберете транспорт" }}
        render={({ field }) => (
          <FormItem className="sm:col-span-2">
            <FormLabel>Транспорт</FormLabel>
            <FormControl>
              <RadioCardGroup
                value={field.value}
                onChange={field.onChange}
                className="sm:grid-cols-3"
                options={[
                  {
                    value: "personal",
                    label: TRANSPORTATION_LABELS.personal,
                    icon: Car,
                  },
                  {
                    value: "organized_sofia",
                    label: TRANSPORTATION_LABELS.organized_sofia,
                    icon: Bus,
                  },
                  {
                    value: "organized_plovdiv",
                    label: TRANSPORTATION_LABELS.organized_plovdiv,
                    icon: Bus,
                  },
                ]}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="transportationDetails"
        render={({ field }) => (
          <FormItem className="sm:col-span-2">
            <FormLabel>Детайли за транспорта</FormLabel>
            <FormControl>
              <Input placeholder="по избор" {...field} />
            </FormControl>
          </FormItem>
        )}
      />

      {isHotel && (
        <FormField
          control={form.control}
          name="diet"
          rules={{
            validate: (v) =>
              form.getValues("accommodationType") !== "organized" ||
              !!v ||
              "Изберете хранене",
          }}
          render={({ field }) => (
            <FormItem className="sm:col-span-2">
              <FormLabel>Хранене</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Изберете…" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {Object.entries(DIET_LABELS).map(([v, label]) => (
                    <SelectItem key={v} value={v}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </div>
  );
}
