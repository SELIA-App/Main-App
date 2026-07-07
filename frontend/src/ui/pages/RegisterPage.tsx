import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { LogIn, Mail, Phone } from "lucide-react";
import { toast } from "sonner";
import { useMe, useMyProfile } from "@/application/me";
import { useSubcategories } from "@/application/categories";
import { useCategories, useEvents } from "@/application/events";
import {
  useCancelMyRegistration,
  useMyRegistration,
  useRegisterForEvent,
  useUpdateMyRegistration,
} from "@/application/registrations";
import { useSchoolCities, useSchoolsByCity } from "@/application/schools";
import {
  ACCOMMODATION_LABELS,
  BENEFACTOR_LABELS,
  DIET_LABELS,
  PARTICIPATION_ROLE_LABELS,
  REGISTRATION_STATUS_COLORS,
  REGISTRATION_STATUS_LABELS,
  TRANSPORTATION_LABELS,
  TSHIRT_SIZES,
  type RegistrationDto,
  type RegistrationForm,
  type SchoolCityDto,
  type SubcategoryDto,
} from "@/core/entities";
import { useAuth } from "../hooks/useAuth";
import { RegistrationLayout } from "../components/RegistrationLayout";
import { Stepper } from "../components/registration/Stepper";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "../components/ui/form";
import { Input } from "../components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";

const SCHOOL_ROLES = ["student", "teacher", "director"];
const STEP_LABELS = ["Вход", "Профил", "Детайли", "Плащане"];

/** Payers that produce an invoice — selecting one implies the invoice fields. */
const INVOICE_PAYERS = ["school", "organization"];

// --- Draft persistence (survives reload + the login redirect round-trip) ---

const draftKey = (eventId: string) => `selia:reg-draft:${eventId}`;

function loadDraft(eventId: string): Values | null {
  try {
    const raw = localStorage.getItem(draftKey(eventId));
    return raw ? (JSON.parse(raw) as Values) : null;
  } catch {
    return null;
  }
}

function saveDraft(eventId: string, values: Values): void {
  try {
    localStorage.setItem(draftKey(eventId), JSON.stringify(values));
  } catch {
    // Ignore quota / unavailable storage — drafting is best-effort.
  }
}

function clearDraft(eventId: string): void {
  try {
    localStorage.removeItem(draftKey(eventId));
  } catch {
    // Ignore.
  }
}

interface Values {
  participationRole: string;
  city: string;
  schoolId: string;
  categoryId: string;
  grade: string;
  tshirtSize: string;
  accommodationType: string;
  transportationType: string;
  transportationDetails: string;
  diet: string;
  benefactorType: string;
  benefactorEik: string;
  benefactorCompanyName: string;
}

function toValues(r: RegistrationDto | null): Values {
  return {
    participationRole: r?.participationRole ?? "",
    city: r?.settlement ?? "",
    schoolId: r?.schoolId ?? "",
    categoryId: r?.categoryId ?? "",
    grade: r?.grade != null ? String(r.grade) : "",
    tshirtSize: r?.tshirtSize ?? "",
    accommodationType: r?.accommodationType ?? "",
    transportationType: r?.transportationType ?? "",
    transportationDetails: r?.transportationDetails ?? "",
    diet: r?.diet ?? "",
    benefactorType: r?.benefactorType ?? "",
    benefactorEik: r?.benefactorEik ?? "",
    benefactorCompanyName: r?.benefactorCompanyName ?? "",
  };
}

/** The grade bracket (subcategory) whose [minGrade, maxGrade] contains `grade`. */
function resolveSubcategory(
  grade: number,
  subcategories: SubcategoryDto[],
): SubcategoryDto | null {
  return (
    subcategories.find(
      (s) =>
        (s.minGrade == null || grade >= s.minGrade) &&
        (s.maxGrade == null || grade <= s.maxGrade),
    ) ?? null
  );
}

function buildPayload(
  v: Values,
  cities: SchoolCityDto[],
  subcategories: SubcategoryDto[],
): RegistrationForm {
  const isSchoolRole = SCHOOL_ROLES.includes(v.participationRole);
  const isStudent = v.participationRole === "student";
  const isHotel = v.accommodationType === "organized";
  const wantsInvoice = INVOICE_PAYERS.includes(v.benefactorType);
  const region = cities.find((c) => c.settlement === v.city)?.region ?? null;
  const grade = v.grade ? Number(v.grade) : null;
  // Grade determines the competition bracket; we still persist the derived
  // subcategory so grouping and scoring keep working off it.
  const subcategoryId =
    isStudent && grade != null
      ? (resolveSubcategory(grade, subcategories)?.id ?? null)
      : null;
  const s = <T,>(x: string) => (x ? (x as T) : null);
  return {
    participationRole: v.participationRole as RegistrationForm["participationRole"],
    settlement: v.city || null,
    region,
    schoolId: isSchoolRole ? v.schoolId || null : null,
    categoryId: isStudent ? v.categoryId || null : null,
    subcategoryId,
    grade: isStudent ? grade : null,
    tshirtSize: s<RegistrationForm["tshirtSize"]>(v.tshirtSize),
    accommodationType: s<RegistrationForm["accommodationType"]>(v.accommodationType),
    transportationType: s<RegistrationForm["transportationType"]>(v.transportationType),
    transportationDetails: v.transportationDetails || null,
    diet: isHotel ? s<RegistrationForm["diet"]>(v.diet) : null,
    benefactorType: s<RegistrationForm["benefactorType"]>(v.benefactorType),
    benefactorEik: wantsInvoice ? v.benefactorEik || null : null,
    benefactorCompanyName: wantsInvoice ? v.benefactorCompanyName || null : null,
  };
}

/** Event id or slug passed as `?event=` — deep links land pre-selected. */
function eventParamFromUrl(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("event") ?? "";
}

/** Step to resume on, from `?step=` — set when returning from the login redirect. */
function stepParamFromUrl(): number {
  if (typeof window === "undefined") return 0;
  const n = Number(new URLSearchParams(window.location.search).get("step"));
  return Number.isInteger(n) && n > 0 ? n : 0;
}

export function RegisterPage() {
  const { isAuthenticated } = useAuth();
  const events = useEvents();
  const [eventId, setEventId] = useState("");
  const [editing, setEditing] = useState(false);
  const myReg = useMyRegistration(eventId || undefined, isAuthenticated);
  const cancelMine = useCancelMyRegistration(eventId);

  // Pre-select from `?event=<id|slug>` once events resolve (matches either).
  useEffect(() => {
    if (eventId) return;
    const param = eventParamFromUrl();
    if (!param) return;
    const match = (events.data ?? []).find(
      (ev) => ev.id === param || ev.slug === param,
    );
    if (match) setEventId(match.id);
  }, [eventId, events.data]);

  const existing = isAuthenticated ? (myReg.data ?? null) : null;

  return (
    <RegistrationLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">
            Регистрация за събитие
          </h1>
          <p className="text-muted-foreground">
            Изберете събитие и попълнете стъпките. Можете да се върнете назад без
            да губите въведеното.
          </p>
        </div>

        <Card>
          <CardContent className="pt-6">
            <label className="mb-2 block text-sm font-medium">Събитие</label>
            <Select
              value={eventId}
              onValueChange={(v) => {
                setEventId(v);
                setEditing(false);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Изберете събитие…" />
              </SelectTrigger>
              <SelectContent>
                {(events.data ?? []).map((ev) => (
                  <SelectItem key={ev.id} value={ev.id}>
                    {ev.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        {!eventId ? null : existing && !editing ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-3">
                Вие сте записани
                <Badge
                  style={{ background: REGISTRATION_STATUS_COLORS[existing.status] }}
                >
                  {REGISTRATION_STATUS_LABELS[existing.status]}
                </Badge>
              </CardTitle>
              <CardDescription>
                {PARTICIPATION_ROLE_LABELS[existing.participationRole]}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex gap-2">
              <Button onClick={() => setEditing(true)}>Редактиране</Button>
              <Button
                variant="outline"
                disabled={cancelMine.isPending}
                onClick={() => {
                  if (window.confirm("Да откажем ли регистрацията?")) {
                    cancelMine.mutate();
                  }
                }}
              >
                {cancelMine.isPending ? "Отказване…" : "Откажи регистрацията"}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <RegistrationWizard
            key={eventId + (editing ? "-edit" : "")}
            eventId={eventId}
            existing={editing ? existing : null}
            onSubmitted={() => setEditing(false)}
          />
        )}
      </div>
    </RegistrationLayout>
  );
}

/** Shows which Logto account the user is signed in with (name/email/phone). */
function AccountSummary() {
  const me = useMe();
  const profile = useMyProfile();
  const p = profile.data;
  const fullName =
    [p?.givenName, p?.familyName].filter(Boolean).join(" ") ||
    p?.name ||
    p?.username ||
    me.data?.subject ||
    "—";
  const initials =
    fullName && fullName !== "—" ? fullName.charAt(0).toUpperCase() : "?";

  return (
    <div className="space-y-3">
      <div className="rounded-lg border bg-muted/30 p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 font-semibold text-primary">
            {p?.avatar ? (
              <img
                src={p.avatar}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              initials
            )}
          </span>
          <div className="min-w-0">
            <div className="truncate font-semibold">
              {profile.isLoading ? "Зареждане…" : fullName}
            </div>
            <div className="text-xs text-muted-foreground">
              Влезли сте с този акаунт
            </div>
          </div>
        </div>

        {(p?.email || p?.phone) && (
          <div className="mt-3 space-y-1.5 text-sm text-muted-foreground">
            {p?.email && (
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0" />
                <span className="truncate">{p.email}</span>
              </div>
            )}
            {p?.phone && (
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0" />
                <span>{p.phone}</span>
              </div>
            )}
          </div>
        )}
      </div>
      <p className="text-sm text-muted-foreground">Продължете към профила.</p>
    </div>
  );
}

function RegistrationWizard({
  eventId,
  existing,
  onSubmitted,
}: {
  eventId: string;
  existing: RegistrationDto | null;
  onSubmitted: () => void;
}) {
  const { isAuthenticated, login } = useAuth();
  // Resume at the step encoded in the URL when returning from the login redirect.
  const [step, setStep] = useState(() =>
    Math.min(stepParamFromUrl(), STEP_LABELS.length - 1),
  );

  // Consume the one-shot `?step=` hint so a later reload doesn't re-jump.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("step")) {
      url.searchParams.delete("step");
      window.history.replaceState({}, "", url);
    }
  }, []);
  const form = useForm<Values>({
    // Editing starts from the saved record; a fresh registration restores any
    // in-progress draft for this event.
    defaultValues: existing ? toValues(existing) : (loadDraft(eventId) ?? toValues(null)),
  });
  const register = useRegisterForEvent(eventId);
  const updateMine = useUpdateMyRegistration(eventId);

  const cities = useSchoolCities();
  const role = form.watch("participationRole");
  const city = form.watch("city");
  const accommodation = form.watch("accommodationType");
  const benefactor = form.watch("benefactorType");
  const categoryId = form.watch("categoryId");
  const grade = form.watch("grade");

  // Persist the in-progress form so a reload or the login round-trip doesn't
  // discard what the participant already typed. Editing an existing
  // registration is not drafted — it starts from the saved record.
  useEffect(() => {
    if (existing) return;
    const sub = form.watch((values) => saveDraft(eventId, values as Values));
    return () => sub.unsubscribe();
  }, [existing, eventId, form]);

  const schools = useSchoolsByCity(
    SCHOOL_ROLES.includes(role) ? city || undefined : undefined,
  );
  const categories = useCategories(role === "student" ? eventId : undefined);
  const subcategories = useSubcategories(
    role === "student" ? categoryId || undefined : undefined,
  );

  const isHotel = accommodation === "organized";
  const isSchoolRole = SCHOOL_ROLES.includes(role);
  const isInvoicePayer = INVOICE_PAYERS.includes(benefactor);
  const matchedGroup =
    role === "student" && grade
      ? resolveSubcategory(Number(grade), subcategories.data ?? [])
      : null;

  const stepFields: (keyof Values)[][] = [
    [],
    ["city", "participationRole", "schoolId", "categoryId", "grade"],
    ["tshirtSize", "accommodationType", "transportationType", "diet"],
    ["benefactorType", "benefactorEik", "benefactorCompanyName"],
  ];

  async function next() {
    const ok = await form.trigger(stepFields[step]);
    if (ok) setStep((s) => Math.min(s + 1, STEP_LABELS.length - 1));
  }

  function submit(values: Values) {
    const payload = buildPayload(values, cities.data ?? [], subcategories.data ?? []);
    clearDraft(eventId);
    const onDone = () => {
      toast.success(existing ? "Регистрацията е обновена" : "Успешна регистрация");
      onSubmitted();
    };
    const onError = (e: unknown) =>
      toast.error(e instanceof Error ? e.message : "Възникна грешка");
    if (existing) {
      updateMine.mutate(payload, { onSuccess: onDone, onError });
    } else {
      register.mutate(payload, { onSuccess: onDone, onError });
    }
  }

  const pending = register.isPending || updateMine.isPending;

  return (
    <Card>
      <CardHeader>
        <Stepper steps={STEP_LABELS} current={step} />
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="space-y-6">
            {/* Step 1 — Account */}
            {step === 0 && (
              <div className="space-y-3">
                <h2 className="text-lg font-semibold">Вход в акаунта</h2>
                {isAuthenticated ? (
                  <AccountSummary />
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      Влезте или създайте акаунт, за да продължите.
                    </p>
                    <Button
                      type="button"
                      onClick={() => {
                        // Return to this event's form, resuming past the account
                        // step (the draft restores what was already typed).
                        const params = new URLSearchParams(
                          window.location.search,
                        );
                        params.set("step", "1");
                        login(`/register?${params.toString()}`);
                      }}
                    >
                      <LogIn className="h-4 w-4" /> Вход / Регистрация
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Step 2 — Profile */}
            {step === 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="city"
                  rules={{ required: "Изберете град" }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Град</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={(v) => {
                          field.onChange(v);
                          form.setValue("schoolId", "");
                        }}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full" disabled={cities.isLoading}>
                            <SelectValue
                              placeholder={
                                cities.isLoading ? "Зареждане…" : "Изберете град…"
                              }
                            />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {(cities.data ?? []).map((c) => (
                            <SelectItem key={c.settlement} value={c.settlement}>
                              {c.settlement}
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
                  name="participationRole"
                  rules={{ required: "Изберете роля" }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Роля</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={(v) => {
                          field.onChange(v);
                          if (!SCHOOL_ROLES.includes(v))
                            form.setValue("schoolId", "");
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
                          {Object.entries(PARTICIPATION_ROLE_LABELS).map(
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
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger
                              className="w-full"
                              disabled={!city || schools.isLoading}
                            >
                              <SelectValue
                                placeholder={
                                  !city
                                    ? "Първо изберете град"
                                    : schools.isLoading
                                      ? "Зареждане…"
                                      : "Изберете училище…"
                                }
                              />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {(schools.data ?? []).map((sc) => (
                              <SelectItem key={sc.id} value={sc.id}>
                                {sc.fullName}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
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
                              // Re-check the grade against the new category's brackets.
                              if (form.getValues("grade"))
                                void form.trigger("grade");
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
                          if (!v) return "Въведете клас";
                          const n = Number(v);
                          if (!Number.isInteger(n) || n < 1 || n > 12)
                            return "Класът трябва да е между 1 и 12";
                          if (
                            categoryId &&
                            !resolveSubcategory(n, subcategories.data ?? [])
                          )
                            return "Няма възрастова група за този клас";
                          return true;
                        },
                      }}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Клас</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={1}
                              max={12}
                              placeholder="напр. 8"
                              {...field}
                            />
                          </FormControl>
                          {matchedGroup ? (
                            <p className="text-xs text-muted-foreground">
                              Възрастова група:{" "}
                              <span className="font-medium">
                                {matchedGroup.name}
                              </span>
                            </p>
                          ) : null}
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </>
                )}
              </div>
            )}

            {/* Step 3 — Attendance details */}
            {step === 2 && (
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
                    <FormItem>
                      <FormLabel>Настаняване</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={(v) => {
                          field.onChange(v);
                          if (v !== "organized") form.setValue("diet", "");
                        }}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Изберете…" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {Object.entries(ACCOMMODATION_LABELS).map(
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
                  name="transportationType"
                  rules={{ required: "Изберете транспорт" }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Транспорт</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Изберете…" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {Object.entries(TRANSPORTATION_LABELS).map(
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
                  name="transportationDetails"
                  render={({ field }) => (
                    <FormItem>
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
            )}

            {/* Step 4 — Payment & billing */}
            {step === 3 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="benefactorType"
                  rules={{ required: "Изберете кой плаща" }}
                  render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>Кой плаща</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={(v) => {
                          field.onChange(v);
                          if (!INVOICE_PAYERS.includes(v)) {
                            form.setValue("benefactorEik", "");
                            form.setValue("benefactorCompanyName", "");
                          }
                        }}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Изберете…" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {Object.entries(BENEFACTOR_LABELS)
                            .filter(([v]) => v !== "none")
                            .map(([v, label]) => (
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

                {/* Choosing an organization payer (school/organization) is the
                    invoice request — no separate checkbox. */}
                {isInvoicePayer && (
                  <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="benefactorEik"
                      rules={{
                        validate: (v) =>
                          !INVOICE_PAYERS.includes(
                            form.getValues("benefactorType"),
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
                          !INVOICE_PAYERS.includes(
                            form.getValues("benefactorType"),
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
            )}

            {/* Footer navigation */}
            <div className="flex items-center justify-between border-t pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep((s) => Math.max(s - 1, 0))}
                disabled={step === 0}
              >
                Назад
              </Button>
              {step < STEP_LABELS.length - 1 ? (
                <Button
                  type="button"
                  onClick={next}
                  disabled={step === 0 && !isAuthenticated}
                >
                  Напред
                </Button>
              ) : (
                <Button type="submit" disabled={pending}>
                  {pending
                    ? "Изпращане…"
                    : existing
                      ? "Запази промените"
                      : "Завърши регистрацията"}
                </Button>
              )}
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
