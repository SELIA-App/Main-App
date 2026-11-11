import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useForm, type Control } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { qk } from "@/application/queryKeys";
import { useCategories } from "@/application/events";
import { useAddParticipation, useRemoveParticipation } from "@/application/participations";
import { useAdminUpdateRegistration } from "@/application/registrations";
import {
  useSetCallStatus,
  useSetLogisticsCallStatus,
} from "@/application/accommodation";
import { useSchoolCities, useSchoolsByCity } from "@/application/schools";
import { schoolOption } from "@/ui/lib/schoolOption";
import type {
  AccommodationType,
  MainCategoryChangeIssues,
  Diet,
  EventParticipant,
  RegistrationDto,
  TransportationType,
  TshirtSize,
} from "@/core/entities";
import type { RegistrationUpdate } from "@/core/ports";
import type { CallStatus, OperationalParticipantDto } from "@/core/entities/accommodation";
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
  DIET_LABELS,
  ROLE_LABELS,
  TRANSPORT_LABELS,
  TSHIRT_LABELS,
  dash,
} from "./labels";
import {
  labelAfterCategoryChange,
  labelMissingMessage,
  labelRequired,
  labelsOfCategory,
  labelToSend,
} from "@/ui/lib/categoryLabels";
import { NON_STUDENT_CATEGORY_HINT, offersMainCategory } from "@/ui/lib/mainCategories";
import { mainCategoryChangeIssues, mainCategoryChoices } from "@/ui/lib/participations";
import { MainCategoryChangeDialog } from "./MainCategoryChangeDialog";
import {
  AdditionalCategoriesEditor,
  type AdditionalCategoriesDraft,
} from "./AdditionalCategories";
import {
  CallStatusField,
  CallStatusReadOnly,
  type CallModule,
} from "./CallStatusField";
import { PaymentInfoFields } from "./PaymentInfoFields";
import {
  PAYMENT_SECTIONS,
  paymentValuesSchema,
  toPaymentPayload,
  toPaymentValues,
  type PaymentValues,
} from "./paymentForm";

// Radix Select can't use "" as an item value; this sentinel represents
// "field cleared / not set" for every nullable Select below.
const NONE = "__none__";

const EMPTY_ADDITIONAL_CATEGORIES_DRAFT: AdditionalCategoriesDraft = {
  add: [],
  remove: [],
};

const editSchema = z.object({
  participationRole: z.string().min(1, "Изберете роля"),
  categoryId: z.string(),
  categoryLabelId: z.string(),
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
  accommodationType: z.string(),
  payment: paymentValuesSchema,
});
type EditValues = z.infer<typeof editSchema>;

function toDefaults(full: EventParticipant | undefined): EditValues {
  const r = full?.registration;
  return {
    participationRole: r?.participationRole ?? "",
    categoryId: r?.categoryId ?? "",
    categoryLabelId: r?.categoryLabelId ?? "",
    grade: r?.grade != null ? String(r.grade) : "",
    settlement: r?.settlement ?? "",
    region: r?.region ?? "",
    schoolId: r?.schoolId ?? "",
    diet: r?.diet ?? "",
    tshirtSize: r?.tshirtSize ?? "",
    transportationType: r?.transportationType ?? "",
    accommodationType: r?.accommodationType ?? "",
    payment: toPaymentValues(r?.payment),
  };
}

const s = <T,>(x: string): T | null => (x ? (x as T) : null);

function toPayload(
  v: EditValues,
  original: EditValues,
  categories: Parameters<typeof labelToSend>[0],
): RegistrationUpdate {
  // The label is sent only when the edit touches the category or the label, so
  // a person who registered before their category had labels is not refused.
  const touchesLabel =
    v.categoryId !== original.categoryId ||
    v.categoryLabelId !== original.categoryLabelId;
  return {
    ...(touchesLabel
      ? { categoryLabelId: labelToSend(categories, v.categoryId, v.categoryLabelId) }
      : {}),
    participationRole: v.participationRole as RegistrationDto["participationRole"],
    categoryId: s<string>(v.categoryId),
    grade: v.grade ? Number(v.grade) : null,
    settlement: s<string>(v.settlement),
    region: s<string>(v.region),
    schoolId: s<string>(v.schoolId),
    diet: s<Diet>(v.diet),
    tshirtSize: s<TshirtSize>(v.tshirtSize),
    transportationType: s<TransportationType>(v.transportationType),
    accommodationType: s<AccommodationType>(v.accommodationType),
    payment: toPaymentPayload(v.payment, v.participationRole === "student"),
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
 * benefactorType, benefactorDetails, benefactorEik, benefactorCompanyName,
 * and the payer / invoice details of each payment section the participant
 * answered (see `PaymentInfoFields`).
 *
 * Names, phone, email, gender and birthdate live in Logto, not this
 * database — they render read-only with a note, never as form fields.
 *
 * „Допълнителни категории“ and the call status are only picked in the sheet:
 * „Запази“ applies them after the registration is saved, „Отказ“ drops them.
 * `callModule` picks whose call it changes: the desks' (Accommodation) or
 * Logistics' own (Logistics); the other one is shown read-only.
 *
 * Sends the full derived payload on every submit (not a diff), matching
 * `registrationForm.ts`'s `buildPayload` convention for this same PATCH
 * family (self-registration's `updateMine` does the same).
 */
export function ParticipantEditSheet({
  eventId,
  row,
  full,
  callModule,
  mayWriteCall,
  showAccommodationCall,
  onOpenChange,
  showAdditionalCategories = false,
}: {
  eventId: string;
  row: OperationalParticipantDto | null;
  full: EventParticipant | undefined;
  callModule: CallModule;
  mayWriteCall: boolean;
  /** On the logistics screens: whether the desks' call is shown, read-only. */
  showAccommodationCall: boolean;
  onOpenChange: (open: boolean) => void;
  /** Shows „Допълнителни категории“; off on the screens that never show them. */
  showAdditionalCategories?: boolean;
}) {
  const open = row !== null;
  const queryClient = useQueryClient();
  const update = useAdminUpdateRegistration(eventId);
  const registrationId = row?.registration.id ?? "";
  const addParticipation = useAddParticipation(eventId, registrationId);
  const removeParticipation = useRemoveParticipation(eventId, registrationId);
  const [draft, setDraft] = useState<AdditionalCategoriesDraft>(
    EMPTY_ADDITIONAL_CATEGORIES_DRAFT,
  );
  const [applyingDraft, setApplyingDraft] = useState(false);
  const deskCall = useSetCallStatus(eventId);
  const logisticsCall = useSetLogisticsCallStatus(eventId);
  const setCall = callModule === "logistics" ? logisticsCall : deskCall;
  const savedCall: CallStatus | undefined = row
    ? callModule === "logistics"
      ? row.logistics.logisticsCallStatus
      : row.logistics.callStatus
    : undefined;
  const [callDraft, setCallDraft] = useState<CallStatus>("not_called");
  // Logistics' call is locked while the person is marked „Няма да дойде“.
  const mayChangeCall =
    mayWriteCall && (callModule !== "logistics" || row?.logistics.willAttend === true);
  const saving = update.isPending || applyingDraft || setCall.isPending;
  const categories = useCategories(eventId);
  const cities = useSchoolCities();

  const form = useForm<EditValues>({
    resolver: zodResolver(editSchema),
    defaultValues: toDefaults(full),
  });

  useEffect(() => {
    if (open) form.reset(toDefaults(full));
  }, [open, full, form]);

  // A new opening starts without picked category changes, at the saved call.
  useEffect(() => {
    if (open) setDraft(EMPTY_ADDITIONAL_CATEGORIES_DRAFT);
  }, [open, registrationId]);
  useEffect(() => {
    if (open && savedCall) setCallDraft(savedCall);
    // Only on opening: the draft must not follow the row while it is edited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, registrationId]);

  /** Writes the picked call status if it changed. True when nothing failed. */
  async function applyCall(): Promise<boolean> {
    if (!row || !mayChangeCall || callDraft === savedCall) return true;
    try {
      await setCall.mutateAsync({
        registrationId: row.registration.id,
        callStatus: callDraft,
      });
      return true;
    } catch {
      // The mutation already shows the error; the sheet stays open.
      return false;
    }
  }

  /**
   * Applies the picked category changes one by one; what fails stays picked,
   * so the sheet stays open to show it. True when all went through.
   */
  async function applyDraft(alreadyRemoved: readonly string[]): Promise<boolean> {
    const left: AdditionalCategoriesDraft = { add: [], remove: [] };
    let failure: unknown = null;
    setApplyingDraft(true);
    try {
      for (const id of draft.remove) {
        if (alreadyRemoved.includes(id)) continue;
        try {
          await removeParticipation.mutateAsync(id);
        } catch (e) {
          failure ??= e;
          left.remove.push(id);
        }
      }
      for (const id of draft.add) {
        try {
          await addParticipation.mutateAsync(id);
        } catch (e) {
          failure ??= e;
          left.add.push(id);
        }
      }
    } finally {
      setApplyingDraft(false);
    }
    setDraft(left);
    if (failure) {
      toast.error(
        `Регистрацията е запазена, но част от допълнителните категории не бяха променени: ${errMessage(failure)}`,
      );
      return false;
    }
    return true;
  }

  const settlement = form.watch("settlement");
  // Keep the participant's current school selectable even if it has been closed.
  const schools = useSchoolsByCity(
    settlement || undefined,
    full?.registration.schoolId,
  );

  // The save the server held back because it touches other participations.
  const [pendingChange, setPendingChange] = useState<{
    values: EditValues;
    issues: MainCategoryChangeIssues;
  } | null>(null);

  function save(values: EditValues, removeParticipationIds?: string[]) {
    if (!row) return;
    const input = toPayload(values, toDefaults(full), categories.data ?? []);
    if (removeParticipationIds?.length) {
      input.removeParticipationIds = removeParticipationIds;
    }
    update.mutate(
      { id: row.registration.id, input },
      {
        onSuccess: async () => {
          setPendingChange(null);
          queryClient.invalidateQueries({
            queryKey: ["events", eventId, "participations"],
          });
          // The shared mutation refreshes `qk.participants` (the admin list it
          // was written for), but several editable fields — КЛАС, ТРАНСПОРТ,
          // НАСТАНЯВАНЕ — are also columns of the accommodation projection,
          // which is a different cache entry. Without this the save succeeds
          // and the table silently keeps showing the old value, which reads as
          // the edit having failed.
          queryClient.invalidateQueries({
            queryKey: qk.accommodationParticipants(eventId),
          });
          if (!(await applyDraft(removeParticipationIds ?? []))) return;
          if (!(await applyCall())) return;
          toast.success("Регистрацията е обновена");
          onOpenChange(false);
        },
        onError: (e) => {
          const issues = mainCategoryChangeIssues(e);
          if (issues) setPendingChange({ values, issues });
          else {
            setPendingChange(null);
            toast.error(errMessage(e));
          }
        },
      },
    );
  }

  const onSubmit = (values: EditValues) => {
    const original = toDefaults(full);
    const touchesLabel =
      values.categoryId !== original.categoryId ||
      values.categoryLabelId !== original.categoryLabelId;
    const missing = touchesLabel
      ? labelMissingMessage(categories.data ?? [], values.categoryId, values.categoryLabelId)
      : null;
    if (missing) {
      form.setError("categoryLabelId", { type: "required", message: missing });
      return;
    }
    save(values);
  };

  const participant = full?.participant;
  const paymentSections = PAYMENT_SECTIONS.filter(
    (section) => full?.registration.payment?.[section],
  );
  const participationRole = form.watch("participationRole");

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
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p>
                    {dash(participant?.name)} · {dash(participant?.phone)} ·{" "}
                    {dash(participant?.email)}
                  </p>
                  <p>
                    Имената, полът и датата на раждане се поправят от
                    организатора в „Събития → Участници“. Имейла и телефона
                    променя самият участник от „Моят профил“.
                  </p>
                </div>

                <CallStatusField
                  module={callModule}
                  value={callDraft}
                  onChange={setCallDraft}
                  disabled={!mayChangeCall || saving}
                />
                {callModule === "accommodation" ? (
                  <CallStatusReadOnly
                    module="logistics"
                    status={row.logistics.logisticsCallStatus}
                  />
                ) : showAccommodationCall ? (
                  <CallStatusReadOnly
                    module="accommodation"
                    status={row.logistics.callStatus}
                  />
                ) : null}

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

                  {offersMainCategory(participationRole, form.watch("categoryId")) ? (
                    <>
                    <FormField
                      control={form.control}
                      name="categoryId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Категория</FormLabel>
                          <Select
                            value={field.value || NONE}
                            onValueChange={(v) => {
                              const next = v === NONE ? "" : v;
                              field.onChange(next);
                              // A label belongs to one category: a new category clears the choice.
                              form.setValue(
                                "categoryLabelId",
                                labelAfterCategoryChange(
                                  categories.data ?? [],
                                  next,
                                  form.getValues("categoryLabelId"),
                                ),
                                { shouldDirty: true },
                              );
                              form.clearErrors("categoryLabelId");
                            }}
                          >
                            <FormControl>
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder="Изберете категория…" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value={NONE}>— Без категория —</SelectItem>
                              {mainCategoryChoices(
                                categories.data ?? [],
                                full?.registration.categoryId,
                              ).map((c) => (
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

                    {labelRequired(categories.data ?? [], form.watch("categoryId")) ? (
                      <FormField
                        control={form.control}
                        name="categoryLabelId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Етикет</FormLabel>
                            <Select
                              value={field.value || NONE}
                              onValueChange={(v) => field.onChange(v === NONE ? "" : v)}
                            >
                              <FormControl>
                                <SelectTrigger className="w-full">
                                  <SelectValue placeholder="Изберете етикет…" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value={NONE}>— Няма —</SelectItem>
                                {labelsOfCategory(
                                  categories.data ?? [],
                                  form.watch("categoryId"),
                                ).map((l) => (
                                  <SelectItem key={l.id} value={l.id}>
                                    {l.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    ) : null}

                      {participationRole !== "student" ? (
                        <p className="text-xs text-muted-foreground sm:col-span-2">
                          {NON_STUDENT_CATEGORY_HINT} За да смените ролята, първо
                          изберете „Без категория“.
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground sm:col-span-2">
                      {NON_STUDENT_CATEGORY_HINT}
                    </p>
                  )}

                  {showAdditionalCategories && row ? (
                    <div className="sm:col-span-2">
                      <AdditionalCategoriesEditor
                        eventId={eventId}
                        registrationId={row.registration.id}
                        current={row.registration.additionalCategories}
                        draft={draft}
                        onDraftChange={setDraft}
                        disabled={saving}
                      />
                    </div>
                  ) : null}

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
                              ...(schools.data ?? []).map((sc) =>
                                schoolOption(sc),
                              ),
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
                </div>

                <PaymentInfoFields
                  // The fields only touch `payment.*`; the sheet's wider form
                  // type is a structural superset.
                  control={form.control as unknown as Control<{ payment: PaymentValues }>}
                  sections={paymentSections}
                  isStudent={participationRole === "student"}
                />
              </form>
            </Form>
          )}
        </div>

        <SheetFooter className="flex-row justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Отказ
          </Button>
          <Button
            type="submit"
            form="participant-edit-form"
            disabled={saving || !full}
          >
            {saving ? "Запазване…" : "Запази"}
          </Button>
        </SheetFooter>
      </SheetContent>
      <MainCategoryChangeDialog
        issues={pendingChange?.issues ?? null}
        pending={update.isPending}
        onCancel={() => setPendingChange(null)}
        onConfirm={(ids) => pendingChange && save(pendingChange.values, ids)}
      />
    </Sheet>
  );
}
