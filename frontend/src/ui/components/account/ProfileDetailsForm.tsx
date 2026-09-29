import { zodResolver } from "@hookform/resolvers/zod";
import { Save } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  CYRILLIC_NAME_PATTERN,
  type ParticipantGender,
  type ParticipantProfileDto,
} from "@/core/entities";
import { Button } from "../ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "../ui/form";
import { Input } from "../ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

const profileDetailsSchema = z.object({
  givenName: z
    .string()
    .trim()
    .min(1, "Въведете собствено име.")
    .regex(CYRILLIC_NAME_PATTERN, "Използвайте кирилица."),
  middleName: z
    .string()
    .trim()
    .min(1, "Въведете бащино име.")
    .regex(CYRILLIC_NAME_PATTERN, "Използвайте кирилица."),
  familyName: z
    .string()
    .trim()
    .min(1, "Въведете фамилия.")
    .regex(CYRILLIC_NAME_PATTERN, "Използвайте кирилица."),
  birthdate: z.iso
    .date("Въведете валидна рождена дата.")
    .refine(
      (value) => value <= new Date().toISOString().slice(0, 10),
      "Датата не може да е в бъдещето.",
    ),
  gender: z
    .enum(["male", "female"])
    .optional()
    .refine((value) => value != null, "Изберете пол."),
});

export type ProfileDetailsFormValue = z.infer<typeof profileDetailsSchema>;

function isParticipantGender(value: string | null): value is ParticipantGender {
  return value === "male" || value === "female";
}

function valuesFromProfile({
  profile,
}: {
  profile: ParticipantProfileDto;
}): ProfileDetailsFormValue {
  return {
    givenName: profile.givenName ?? "",
    middleName: profile.middleName ?? "",
    familyName: profile.familyName ?? "",
    birthdate: profile.birthdate ?? "",
    gender: isParticipantGender(profile.gender) ? profile.gender : undefined,
  };
}

export function ProfileDetailsForm({
  profile,
  isSaving,
  onSubmit,
}: {
  profile: ParticipantProfileDto;
  isSaving: boolean;
  onSubmit: (values: ProfileDetailsFormValue) => void | Promise<void>;
}) {
  const form = useForm<ProfileDetailsFormValue>({
    resolver: zodResolver(profileDetailsSchema),
    defaultValues: valuesFromProfile({ profile }),
  });

  useEffect(() => {
    form.reset(valuesFromProfile({ profile }));
  }, [form, profile]);

  return (
    <Form {...form}>
      <form className="grid gap-5" onSubmit={form.handleSubmit(onSubmit)}>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            control={form.control}
            name="givenName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Собствено име</FormLabel>
                <FormControl>
                  <Input className="account-profile-input" autoComplete="given-name" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="middleName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Бащино име</FormLabel>
                <FormControl>
                  <Input className="account-profile-input" autoComplete="additional-name" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="familyName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Фамилия</FormLabel>
                <FormControl>
                  <Input className="account-profile-input" autoComplete="family-name" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            control={form.control}
            name="birthdate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Рождена дата</FormLabel>
                <FormControl>
                  <Input
                    className="account-profile-input"
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="gender"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Пол</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="account-profile-input w-full">
                      <SelectValue placeholder="Изберете пол…" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="male">Мъж</SelectItem>
                    <SelectItem value="female">Жена</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <Button
          className="account-profile-save justify-self-start"
          type="submit"
          disabled={isSaving || !form.formState.isDirty}
        >
          <Save className="h-4 w-4" />
          {isSaving ? "Запазване…" : "Запази промените"}
        </Button>
      </form>
    </Form>
  );
}
