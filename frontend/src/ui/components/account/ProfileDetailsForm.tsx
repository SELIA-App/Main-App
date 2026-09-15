import { zodResolver } from "@hookform/resolvers/zod";
import { Save } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  CYRILLIC_NAME_PATTERN,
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
});

export type ProfileDetailsFormValue = z.infer<typeof profileDetailsSchema>;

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
                  <Input autoComplete="given-name" {...field} />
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
                  <Input autoComplete="additional-name" {...field} />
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
                  <Input autoComplete="family-name" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <FormField
          control={form.control}
          name="birthdate"
          render={({ field }) => (
            <FormItem className="sm:max-w-xs">
              <FormLabel>Рождена дата</FormLabel>
              <FormControl>
                <Input
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button
          className="justify-self-start"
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
