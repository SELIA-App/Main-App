import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { qk } from "@/application/queryKeys";
import { useCategories } from "@/application/events";
import { useAdminUpdateRegistration } from "@/application/registrations";
import { useSchoolCities, useSchoolsByCity } from "@/application/schools";
import type {
  AccommodationType,
  BenefactorType,
  Diet,
  EventParticipant,
  RegistrationDto,
  TransportationType,
  TshirtSize,
} from "@/core/entities";
import type { AdminRegistrationUpdate } from "@/core/ports";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { Button } from "@/ui/components/ui/button";
import { Combobox } from "@/ui/components/ui/combobox";
import {
  Form,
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";
import {
  ACCOMMODATION_TYPE_LABELS,
  BENEFACTOR_LABELS,
  DIET_LABELS,
  ROLE_LABELS,
  TRANSPORT_LABELS,
  TSHIRT_LABELS,
  dash,
} from "./labels";

// Radix Select can't use "" as an item value; this sentinel represents
// "field cleared / not set" for every nullable Select below.
const NONE = "__none__";

const editSchema = z.object({
  participationRole: z.string().min(1, "Изберете роля"),
  categoryId: z.string(),
  grade: z
    .string()
    .refine((v) => v === "" || Number.isInteger(Number(v)), {
      message: "Класът трябва да е цяло число",
    }),
  settlement: z.string(),
  region: z.string(),
  schoolId: z.string(),
  diet: z.string(),
  tshirtSize: z.string(),
  transportationType: z.string(),
  transportationDetails: z.string(),
  accommodationType: z.string(),
  benefactorType: z.string(),
  benefactorDetails: z.string(),
  benefactorEik: z.string(),
  benefactorCompanyName: z.string(),
});
type EditValues = z.infer<typeof editSchema>;

function toDefaults(full: EventParticipant | undefined): EditValues {
  const r = full?.registration;
  return {
    participationRole: r?.participationRole ?? "",
    categoryId: r?.categoryId ?? "",
    grade: r?.grade != null ? String(r.grade) : "",
    settlement: r?.settlement ?? "",
    region: r?.region ?? "",
    schoolId: r?.schoolId ?? "",
    diet: r?.diet ?? "",
    tshirtSize: r?.tshirtSize ?? "",
    transportationType: r?.transportationType ?? "",
    transportationDetails: r?.transportationDetails ?? "",
    accommodationType: r?.accommodationType ?? "",
    benefactorType: r?.benefactorType ?? "",
    benefactorDetails: r?.benefactorDetails ?? "",
    benefactorEik: r?.benefactorEik ?? "",
    benefactorCompanyName: r?.benefactorCompanyName ?? "",
  };
}

const s = <T,>(x: string): T | null => (x ? (x as T) : null);

function toPayload(v: EditValues): AdminRegistrationUpdate {
  return {
    participationRole: v.participationRole as RegistrationDto["participationRole"],
    categoryId: s<string>(v.categoryId),
    grade: v.grade ? Number(v.grade) : null,
    settlement: s<string>(v.settlement),
    region: s<string>(v.region),
    schoolId: s<string>(v.schoolId),
    diet: s<Diet>(v.diet),
    tshirtSize: s<TshirtSize>(v.tshirtSize),
    transportationType: s<TransportationType>(v.transportationType),
    transportationDetails: s<string>(v.transportationDetails),
    accommodationType: s<AccommodationType>(v.accommodationType),
    benefactorType: s<BenefactorType>(v.benefactorType),
    benefactorDetails: s<string>(v.benefactorDetails),
    benefactorEik: s<string>(v.benefactorEik),
    benefactorCompanyName: s<string>(v.benefactorCompanyName),
  };
}

const errMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Неуспешен запис";

/**
 * `Редактирай` (Task 19) — opened by the ДЕЙСТВИЯ column's edit button.
 * Editable fields are exactly what `PATCH /registrations/:id` accepts and
 * this sheet chooses to expose (see the task brief): participationRole,
 * categoryId, grade, schoolId, region, settlement, diet, tshirtSize,
 * transportationType, transportationDetails, accommodationType,
 * benefactorType, benefactorDetails, benefactorEik, benefactorCompanyName.
 *
 * Names, phone, email, gender and birthdate live in Logto, not this
 * database — they render read-only with a note, never as form fields.
 *
 * Sends the full derived payload on every submit (not a diff), matching
 * `registrationForm.ts`'s `buildPayload` convention for this same PATCH
 * family (self-registration's `updateMine` does the same).
 */
export function ParticipantEditSheet({
  eventId,
  row,
  full,
  onOpenChange,
}: {
  eventId: string;
  row: OperationalParticipantDto | null;
  full: EventParticipant | undefined;
  onOpenChange: (open: boolean) => void;
}) {
  const open = row !== null;
  const queryClient = useQueryClient();
  const update = useAdminUpdateRegistration(eventId);
  const categories = useCategories(eventId);
  const cities = useSchoolCities();

  const form = useForm<EditValues>({
    resolver: zodResolver(editSchema),
    defaultValues: toDefaults(full),
  });

  useEffect(() => {
    if (open) form.reset(toDefaults(full));
  }, [open, full, form]);

  const settlement = form.watch("settlement");
  const schools = useSchoolsByCity(settlement || undefined);

  function onSubmit(values: EditValues) {
    if (!row) return;
    update.mutate(
      { id: row.registration.id, input: toPayload(values) },
      {
        onSuccess: () => {
          // The shared mutation refreshes `qk.participants` (the admin list it
          // was written for), but several editable fields — КЛАС, ТРАНСПОРТ,
          // НАСТАНЯВАНЕ — are also columns of the accommodation projection,
          // which is a different cache entry. Without this the save succeeds
          // and the table silently keeps showing the old value, which reads as
          // the edit having failed.
          queryClient.invalidateQueries({
            queryKey: qk.accommodationParticipants(eventId),
          });
          toast.success("Регистрацията е обновена");
          onOpenChange(false);
        },
        onError: (e) => toast.error(errMessage(e)),
      },
    );
  }

  const participant = full?.participant;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 sm:max-w-xl"
      >
        <SheetHeader>
          <SheetTitle>Редактирай участник</SheetTitle>
          <SheetDescription>
            {row
              ? `${dash(row.participant?.name)} · ${dash(row.registration.code)}`
              : ""}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-4">
          {!row || !full ? (
            <p className="py-6 text-sm text-muted-foreground">Зареждане…</p>
          ) : (
            <Form {...form}>
              <form
                id="participant-edit-form"
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-4 py-4"
              >
                <div className="space-y-1 rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                  <p>
                    Имена, телефон, имейл, пол и дата на раждане се управляват
                    през Logto — не се редактират тук.
                  </p>
                  <p>
                    {dash(participant?.name)} · {dash(participant?.phone)} ·{" "}
                    {dash(participant?.email)}
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="participationRole"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Роля</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Изберете роля…" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {Object.entries(ROLE_LABELS).map(([v, label]) => (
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

                  <FormField
                    control={form.control}
                    name="grade"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Клас</FormLabel>
                        <FormControl>
                          <Input type="number" placeholder="напр. 8" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="categoryId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Категория</FormLabel>
                        <Select
                          value={field.value || NONE}
                          onValueChange={(v) => field.onChange(v === NONE ? "" : v)}
                        >
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Изберете категория…" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value={NONE}>— Без категория —</SelectItem>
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
                    name="settlement"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Град</FormLabel>
                        <FormControl>
                          <Combobox
                            value={field.value}
                            onChange={(v) => {
                              field.onChange(v);
                              const match = (cities.data ?? []).find(
                                (c) => c.settlement === v,
                              );
                              form.setValue("region", match?.region ?? "");
                              form.setValue("schoolId", "");
                            }}
                            placeholder={
                              cities.isLoading ? "Зареждане…" : "Изберете град…"
                            }
                            searchPlaceholder="Търсене на град…"
                            options={[
                              { value: "", label: "— Без град —" },
                              ...(cities.data ?? []).map((c) => ({
                                value: c.settlement,
                                label: c.settlement,
                              })),
                            ]}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="schoolId"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2">
                        <FormLabel>Училище</FormLabel>
                        <FormControl>
                          <Combobox
                            value={field.value}
                            onChange={field.onChange}
                            disabled={!settlement || schools.isLoading}
                            placeholder={
                              !settlement
                                ? "Първо изберете град"
                                : schools.isLoading
                                  ? "Зареждане…"
                                  : "Изберете училище…"
                            }
                            searchPlaceholder="Търсене на училище…"
                            options={[
                              { value: "", label: "— Без училище —" },
                              ...(schools.data ?? []).map((sc) => ({
                                value: sc.id,
                                label: sc.fullName,
                              })),
                            ]}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="diet"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Храна</FormLabel>
                        <Select
                          value={field.value || NONE}
                          onValueChange={(v) => field.onChange(v === NONE ? "" : v)}
                        >
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Изберете…" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value={NONE}>— Няма —</SelectItem>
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

                  <FormField
                    control={form.control}
                    name="tshirtSize"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Размер на тениска</FormLabel>
                        <Select
                          value={field.value || NONE}
                          onValueChange={(v) => field.onChange(v === NONE ? "" : v)}
                        >
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Изберете размер…" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value={NONE}>— Няма —</SelectItem>
                            {Object.entries(TSHIRT_LABELS).map(([v, label]) => (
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

                  <FormField
                    control={form.control}
                    name="transportationType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Транспорт</FormLabel>
                        <Select
                          value={field.value || NONE}
                          onValueChange={(v) => field.onChange(v === NONE ? "" : v)}
                        >
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Изберете транспорт…" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value={NONE}>— Няма —</SelectItem>
                            {Object.entries(TRANSPORT_LABELS).map(([v, label]) => (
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

                  <FormField
                    control={form.control}
                    name="transportationDetails"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2">
                        <FormLabel>Детайли за транспорта</FormLabel>
                        <FormControl>
                          <Input placeholder="по избор" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="accommodationType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Настаняване</FormLabel>
                        <Select
                          value={field.value || NONE}
                          onValueChange={(v) => field.onChange(v === NONE ? "" : v)}
                        >
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Изберете…" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value={NONE}>— Няма —</SelectItem>
                            {Object.entries(ACCOMMODATION_TYPE_LABELS).map(
                              ([v, label]) => (
                                <SelectItem key={v} value={v}>
                                  {label}
                                </SelectItem>
                              ),
                            )}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="benefactorType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Кой плаща</FormLabel>
                        <Select
                          value={field.value || NONE}
                          onValueChange={(v) => field.onChange(v === NONE ? "" : v)}
                        >
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Изберете…" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value={NONE}>— Няма —</SelectItem>
                            {Object.entries(BENEFACTOR_LABELS).map(([v, label]) => (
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

                  <FormField
                    control={form.control}
                    name="benefactorCompanyName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Фактура име</FormLabel>
                        <FormControl>
                          <Input placeholder="по избор" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="benefactorEik"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>ЕИК</FormLabel>
                        <FormControl>
                          <Input placeholder="по избор" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="benefactorDetails"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2">
                        <FormLabel>Получател</FormLabel>
                        <FormControl>
                          <Input placeholder="по избор" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </form>
            </Form>
          )}
        </div>

        <SheetFooter className="flex-row justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={update.isPending}
          >
            Отказ
          </Button>
          <Button
            type="submit"
            form="participant-edit-form"
            disabled={update.isPending || !full}
          >
            {update.isPending ? "Запазване…" : "Запази"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
