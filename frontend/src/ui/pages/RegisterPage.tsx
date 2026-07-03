import { useState } from "react";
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
  TRANSPORTATION_LABELS,
  TSHIRT_SIZES,
  type RegistrationDto,
  type RegistrationForm,
  type SchoolCityDto,
} from "@/core/entities";
import { useAuth } from "../hooks/useAuth";
import { RegistrationLayout } from "../components/RegistrationLayout";
import { Stepper } from "../components/registration/Stepper";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Checkbox } from "../components/ui/checkbox";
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
import { Select } from "../components/ui/select";

const SCHOOL_ROLES = ["student", "teacher", "director"];
const STEP_LABELS = ["Вход", "Профил", "Детайли", "Плащане"];

const STATUS_COLORS: Record<string, string> = {
  pending: "var(--brand-gold)",
  confirmed: "var(--brand-green)",
  cancelled: "var(--brand-red)",
  waitlisted: "var(--brand-purple)",
};

interface Values {
  participationRole: string;
  city: string;
  schoolId: string;
  categoryId: string;
  subcategoryId: string;
  tshirtSize: string;
  accommodationType: string;
  transportationType: string;
  transportationDetails: string;
  diet: string;
  benefactorType: string;
  wantsInvoice: boolean;
  benefactorEik: string;
  benefactorCompanyName: string;
}

function toValues(r: RegistrationDto | null): Values {
  return {
    participationRole: r?.participationRole ?? "",
    city: r?.settlement ?? "",
    schoolId: r?.schoolId ?? "",
    categoryId: r?.categoryId ?? "",
    subcategoryId: r?.subcategoryId ?? "",
    tshirtSize: r?.tshirtSize ?? "",
    accommodationType: r?.accommodationType ?? "",
    transportationType: r?.transportationType ?? "",
    transportationDetails: r?.transportationDetails ?? "",
    diet: r?.diet ?? "",
    benefactorType: r?.benefactorType ?? "",
    wantsInvoice: Boolean(r?.benefactorEik || r?.benefactorCompanyName),
    benefactorEik: r?.benefactorEik ?? "",
    benefactorCompanyName: r?.benefactorCompanyName ?? "",
  };
}

function buildPayload(v: Values, cities: SchoolCityDto[]): RegistrationForm {
  const isSchoolRole = SCHOOL_ROLES.includes(v.participationRole);
  const isStudent = v.participationRole === "student";
  const isHotel = v.accommodationType === "organized";
  const wantsInvoice = v.benefactorType === "school" && v.wantsInvoice;
  const region = cities.find((c) => c.settlement === v.city)?.region ?? null;
  const s = <T,>(x: string) => (x ? (x as T) : null);
  return {
    participationRole: v.participationRole as RegistrationForm["participationRole"],
    settlement: v.city || null,
    region,
    schoolId: isSchoolRole ? v.schoolId || null : null,
    categoryId: isStudent ? v.categoryId || null : null,
    subcategoryId: isStudent ? v.subcategoryId || null : null,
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

export function RegisterPage() {
  const { isAuthenticated } = useAuth();
  const events = useEvents();
  const [eventId, setEventId] = useState("");
  const [editing, setEditing] = useState(false);
  const myReg = useMyRegistration(eventId || undefined, isAuthenticated);
  const cancelMine = useCancelMyRegistration(eventId);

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
              onChange={(e) => {
                setEventId(e.target.value);
                setEditing(false);
              }}
            >
              <option value="">Изберете събитие…</option>
              {(events.data ?? []).map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name}
                </option>
              ))}
            </Select>
          </CardContent>
        </Card>

        {!eventId ? null : existing && !editing ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-3">
                Вие сте записани
                <Badge style={{ background: STATUS_COLORS[existing.status] }}>
                  {existing.status}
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
  const [step, setStep] = useState(0);
  const form = useForm<Values>({ defaultValues: toValues(existing) });
  const register = useRegisterForEvent(eventId);
  const updateMine = useUpdateMyRegistration(eventId);

  const cities = useSchoolCities();
  const role = form.watch("participationRole");
  const city = form.watch("city");
  const accommodation = form.watch("accommodationType");
  const benefactor = form.watch("benefactorType");
  const categoryId = form.watch("categoryId");
  const wantsInvoice = form.watch("wantsInvoice");

  const schools = useSchoolsByCity(
    SCHOOL_ROLES.includes(role) ? city || undefined : undefined,
  );
  const categories = useCategories(role === "student" ? eventId : undefined);
  const subcategories = useSubcategories(
    role === "student" ? categoryId || undefined : undefined,
  );

  const isHotel = accommodation === "organized";
  const isSchoolRole = SCHOOL_ROLES.includes(role);
  const isSchoolPayer = benefactor === "school";

  const stepFields: (keyof Values)[][] = [
    [],
    ["city", "participationRole", "schoolId", "categoryId", "subcategoryId"],
    ["tshirtSize", "accommodationType", "transportationType", "diet"],
    ["benefactorType", "benefactorEik", "benefactorCompanyName"],
  ];

  async function next() {
    const ok = await form.trigger(stepFields[step]);
    if (ok) setStep((s) => Math.min(s + 1, STEP_LABELS.length - 1));
  }

  function submit(values: Values) {
    const payload = buildPayload(values, cities.data ?? []);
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
                    <Button type="button" onClick={() => login("/register")}>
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
                      <FormControl>
                        <Select
                          {...field}
                          disabled={cities.isLoading}
                          onChange={(e) => {
                            field.onChange(e);
                            form.setValue("schoolId", "");
                          }}
                        >
                          <option value="">
                            {cities.isLoading ? "Зареждане…" : "Изберете град…"}
                          </option>
                          {(cities.data ?? []).map((c) => (
                            <option key={c.settlement} value={c.settlement}>
                              {c.settlement}
                            </option>
                          ))}
                        </Select>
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
                      <FormControl>
                        <Select
                          {...field}
                          onChange={(e) => {
                            const v = e.target.value;
                            field.onChange(e);
                            if (!SCHOOL_ROLES.includes(v))
                              form.setValue("schoolId", "");
                            if (v !== "student") {
                              form.setValue("categoryId", "");
                              form.setValue("subcategoryId", "");
                            }
                          }}
                        >
                          <option value="">Изберете роля…</option>
                          {Object.entries(PARTICIPATION_ROLE_LABELS).map(
                            ([v, label]) => (
                              <option key={v} value={v}>
                                {label}
                              </option>
                            ),
                          )}
                        </Select>
                      </FormControl>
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
                          <Select
                            {...field}
                            disabled={!city || schools.isLoading}
                          >
                            <option value="">
                              {!city
                                ? "Първо изберете град"
                                : schools.isLoading
                                  ? "Зареждане…"
                                  : "Изберете училище…"}
                            </option>
                            {(schools.data ?? []).map((sc) => (
                              <option key={sc.id} value={sc.id}>
                                {sc.fullName}
                              </option>
                            ))}
                          </Select>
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
                          <FormControl>
                            <Select
                              {...field}
                              disabled={categories.isLoading}
                              onChange={(e) => {
                                field.onChange(e);
                                form.setValue("subcategoryId", "");
                              }}
                            >
                              <option value="">Изберете категория…</option>
                              {(categories.data ?? []).map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </Select>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="subcategoryId"
                      rules={{
                        validate: (v) =>
                          form.getValues("participationRole") !== "student" ||
                          !!v ||
                          "Изберете възрастова група",
                      }}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Възрастова група</FormLabel>
                          <FormControl>
                            <Select
                              {...field}
                              disabled={!categoryId || subcategories.isLoading}
                            >
                              <option value="">Изберете група…</option>
                              {(subcategories.data ?? []).map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </Select>
                          </FormControl>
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
                      <FormControl>
                        <Select {...field}>
                          <option value="">Изберете размер…</option>
                          {TSHIRT_SIZES.map((s) => (
                            <option key={s} value={s}>
                              {s.toUpperCase()}
                            </option>
                          ))}
                        </Select>
                      </FormControl>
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
                      <FormControl>
                        <Select
                          {...field}
                          onChange={(e) => {
                            field.onChange(e);
                            if (e.target.value !== "organized")
                              form.setValue("diet", "");
                          }}
                        >
                          <option value="">Изберете…</option>
                          {Object.entries(ACCOMMODATION_LABELS).map(
                            ([v, label]) => (
                              <option key={v} value={v}>
                                {label}
                              </option>
                            ),
                          )}
                        </Select>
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
                    <FormItem>
                      <FormLabel>Транспорт</FormLabel>
                      <FormControl>
                        <Select {...field}>
                          <option value="">Изберете…</option>
                          {Object.entries(TRANSPORTATION_LABELS).map(
                            ([v, label]) => (
                              <option key={v} value={v}>
                                {label}
                              </option>
                            ),
                          )}
                        </Select>
                      </FormControl>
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
                        <FormControl>
                          <Select {...field}>
                            <option value="">Изберете…</option>
                            {Object.entries(DIET_LABELS).map(([v, label]) => (
                              <option key={v} value={v}>
                                {label}
                              </option>
                            ))}
                          </Select>
                        </FormControl>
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
                      <FormControl>
                        <Select
                          {...field}
                          onChange={(e) => {
                            field.onChange(e);
                            if (e.target.value !== "school") {
                              form.setValue("wantsInvoice", false);
                              form.setValue("benefactorEik", "");
                              form.setValue("benefactorCompanyName", "");
                            }
                          }}
                        >
                          <option value="">Изберете…</option>
                          {Object.entries(BENEFACTOR_LABELS)
                            .filter(([v]) => v !== "none")
                            .map(([v, label]) => (
                              <option key={v} value={v}>
                                {label}
                              </option>
                            ))}
                        </Select>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {isSchoolPayer && (
                  <div className="space-y-4 sm:col-span-2">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                      <Checkbox
                        checked={wantsInvoice}
                        onCheckedChange={(checked) => {
                          const on = checked === true;
                          form.setValue("wantsInvoice", on);
                          if (!on) {
                            form.setValue("benefactorEik", "");
                            form.setValue("benefactorCompanyName", "");
                          }
                        }}
                      />
                      Искам фактура
                    </label>

                    {wantsInvoice && (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <FormField
                          control={form.control}
                          name="benefactorEik"
                          rules={{
                            validate: (v) =>
                              !(
                                form.getValues("benefactorType") === "school" &&
                                form.getValues("wantsInvoice")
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
                              !(
                                form.getValues("benefactorType") === "school" &&
                                form.getValues("wantsInvoice")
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
