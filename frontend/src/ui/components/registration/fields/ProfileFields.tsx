import type { UseFormReturn } from "react-hook-form";
import { useSubcategories } from "@/application/categories";
import { useCategories } from "@/application/events";
import { useSchoolCities, useSchoolsByCity } from "@/application/schools";
import { PARTICIPATION_ROLE_LABELS } from "@/core/entities";
import { Combobox } from "@/ui/components/ui/combobox";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/ui/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  GRADES,
  resolveSubcategory,
  SCHOOL_ROLES,
  type Values,
} from "../registrationForm";

export function ProfileFields({
  form,
  eventId,
}: {
  form: UseFormReturn<Values>;
  eventId: string;
}) {
  const cities = useSchoolCities();
  const role = form.watch("participationRole");
  const city = form.watch("city");
  const categoryId = form.watch("categoryId");
  const grade = form.watch("grade");
  const schools = useSchoolsByCity(
    SCHOOL_ROLES.includes(role) ? city || undefined : undefined,
  );
  const categories = useCategories(role === "student" ? eventId : undefined);
  const subcategories = useSubcategories(
    role === "student" ? categoryId || undefined : undefined,
  );
  const isSchoolRole = SCHOOL_ROLES.includes(role);
  const matchedGroup =
    role === "student" && grade
      ? resolveSubcategory(Number(grade), subcategories.data ?? [])
      : null;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField
        control={form.control}
        name="city"
        rules={{ required: "Изберете град" }}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Град</FormLabel>
            <FormControl>
              <Combobox
                value={field.value}
                onChange={(v) => {
                  field.onChange(v);
                  form.setValue("schoolId", "");
                }}
                placeholder={cities.isLoading ? "Зареждане…" : "Изберете град…"}
                searchPlaceholder="Търсене на град…"
                options={(cities.data ?? []).map((c) => ({
                  value: c.settlement,
                  label: c.settlement,
                }))}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="participationRole"
        rules={{ required: "Изберете роля" }}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Роля</FormLabel>
            <Select
              value={field.value}
              onValueChange={(v) => {
                field.onChange(v);
                if (!SCHOOL_ROLES.includes(v)) form.setValue("schoolId", "");
                if (v !== "student") {
                  form.setValue("categoryId", "");
                  form.setValue("grade", "");
                }
              }}
            >
              <FormControl>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Изберете роля…" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {Object.entries(PARTICIPATION_ROLE_LABELS).map(([v, label]) => (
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

      {isSchoolRole && (
        <FormField
          control={form.control}
          name="schoolId"
          rules={{
            validate: (v) =>
              !SCHOOL_ROLES.includes(form.getValues("participationRole")) ||
              !!v ||
              "Изберете училище",
          }}
          render={({ field }) => (
            <FormItem className="sm:col-span-2">
              <FormLabel>Училище</FormLabel>
              <FormControl>
                <Combobox
                  value={field.value}
                  onChange={field.onChange}
                  disabled={!city || schools.isLoading}
                  placeholder={
                    !city
                      ? "Първо изберете град"
                      : schools.isLoading
                        ? "Зареждане…"
                        : "Изберете училище…"
                  }
                  searchPlaceholder="Търсене на училище…"
                  options={(schools.data ?? []).map((sc) => ({
                    value: sc.id,
                    label: sc.fullName,
                  }))}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      {role === "student" && (
        <>
          <FormField
            control={form.control}
            name="categoryId"
            rules={{
              validate: (v) =>
                form.getValues("participationRole") !== "student" ||
                !!v ||
                "Изберете категория",
            }}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Категория</FormLabel>
                <Select
                  value={field.value}
                  onValueChange={(v) => {
                    field.onChange(v);
                    if (form.getValues("grade")) void form.trigger("grade");
                  }}
                >
                  <FormControl>
                    <SelectTrigger
                      className="w-full"
                      disabled={categories.isLoading}
                    >
                      <SelectValue placeholder="Изберете категория…" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {(categories.data ?? []).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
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
            name="grade"
            rules={{
              validate: (v) => {
                if (form.getValues("participationRole") !== "student")
                  return true;
                if (!v) return "Изберете клас";
                if (
                  categoryId &&
                  !resolveSubcategory(Number(v), subcategories.data ?? [])
                )
                  return "Няма възрастова група за този клас";
                return true;
              },
            }}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Клас</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Изберете клас…" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {GRADES.map((g) => (
                      <SelectItem key={g} value={String(g)}>
                        {g}. клас
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {matchedGroup ? (
                  <p className="text-xs text-muted-foreground">
                    Възрастова група:{" "}
                    <span className="font-medium">{matchedGroup.name}</span>
                  </p>
                ) : null}
                <FormMessage />
              </FormItem>
            )}
          />
        </>
      )}
    </div>
  );
}
