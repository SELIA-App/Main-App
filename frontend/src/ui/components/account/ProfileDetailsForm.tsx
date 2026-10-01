import { zodResolver } from "@hookform/resolvers/zod";
import { Save } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  hasAtLeastTwoCyrillicLettersPerWord,
  PERSON_NAME_MAX_LENGTH,
  PERSON_NAME_MIN_LENGTH,
  PERSON_NAME_PATTERN,
  type ParticipantGender,
  type ParticipantProfileDto,
} from "@/core/entities";
import { getBirthdateRange } from "@/lib/datetime";
import { BirthdayField } from "@/ui/components/BirthdayField";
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

const profileNameSchema = (requiredMessage: string) =>
  z
    .string()
    .trim()
    .min(1, requiredMessage)
    .min(PERSON_NAME_MIN_LENGTH, "Името трябва да съдържа поне 2 символа.")
    .max(PERSON_NAME_MAX_LENGTH, "Името не може да надвишава 128 символа.")
    .regex(
      PERSON_NAME_PATTERN,
      "Използвайте само кирилица, единични интервали, тирета или апострофи.",
    )
    .refine(
      hasAtLeastTwoCyrillicLettersPerWord,
      "Всяка част от името трябва да съдържа поне 2 букви.",
    );

const profileDetailsSchema = z.object({
  givenName: profileNameSchema("Въведете собствено име."),
  middleName: profileNameSchema("Въведете бащино име."),
  familyName: profileNameSchema("Въведете фамилия."),
  birthdate: z.iso
    .date("Въведете валидна рождена дата.")
    .refine(
      (value) => value <= getBirthdateRange().max,
      "Датата не може да е в бъдещето.",
    )
    .refine(
      (value) => value >= getBirthdateRange().min,
      "Рождената дата не може да е преди повече от 100 години.",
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
        <div className="grid items-start gap-4 sm:grid-cols-3">
          <FormField
            control={form.control}
            name="givenName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Собствено име</FormLabel>
                <FormControl>
                  <Input
                    className="account-profile-input"
                    autoComplete="given-name"
                    minLength={PERSON_NAME_MIN_LENGTH}
                    maxLength={PERSON_NAME_MAX_LENGTH}
                    {...field}
                  />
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
                  <Input
                    className="account-profile-input"
                    autoComplete="additional-name"
                    minLength={PERSON_NAME_MIN_LENGTH}
                    maxLength={PERSON_NAME_MAX_LENGTH}
                    {...field}
                  />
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
                  <Input
                    className="account-profile-input"
                    autoComplete="family-name"
                    minLength={PERSON_NAME_MIN_LENGTH}
                    maxLength={PERSON_NAME_MAX_LENGTH}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="grid items-start gap-4 sm:grid-cols-3">
          <BirthdayField
            control={form.control}
            name="birthdate"
            label="Рождена дата"
            className="account-profile-input"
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
