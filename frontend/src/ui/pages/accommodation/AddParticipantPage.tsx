import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Loader2, Search, UserPlus } from "lucide-react";
import { toast } from "sonner";
import {
  useCreateParticipant,
  useLookupAccount,
} from "@/application/accommodation";
import { useSubcategories } from "@/application/categories";
import {
  labelAfterCategoryChange,
  labelMissingMessage,
  labelRequired,
  labelsOfCategory,
  labelToSend,
} from "@/ui/lib/categoryLabels";
import { NON_STUDENT_CATEGORY_HINT, mainCategories } from "@/ui/lib/mainCategories";
import { useCategories } from "@/application/events";
import { useMe } from "@/application/me";
import { useSchoolCities, useSchoolsByCity } from "@/application/schools";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type {
  AccommodationType,
  Diet,
  GuardianType,
  ParticipationRole,
  TransportationType,
  TshirtSize,
} from "@/core/entities";
import type { DeskParticipantInput } from "@/core/ports";
import { isAtLeastAge } from "@/lib/datetime";
import {
  ACCOMMODATION_TYPE_LABELS,
  DIET_LABELS,
  PAYMENT_STATUS_LABELS,
  paymentStatusesFor,
  PAYER_LABELS,
  ROLE_LABELS,
  TRANSACTION_LABELS,
  TRANSPORT_LABELS,
  TSHIRT_LABELS,
} from "@/ui/components/accommodation/labels";
import { toPaymentPayload } from "@/ui/components/accommodation/paymentForm";
import {
  canAddParticipant,
  canMarkNewParticipantArrived,
  canWritePayment,
} from "@/ui/components/accommodation/scopes";
import { Button } from "@/ui/components/ui/button";
import { Combobox } from "@/ui/components/ui/combobox";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Textarea } from "@/ui/components/ui/textarea";
import { PageTitle } from "@/ui/components/ui/typography";
import {
  normalizeGuardianPhone,
  normalizePhoneNumber,
  validateBirthdateAndAge,
  validateBulgarianPhone,
  validateParentName,
  validateSingleCyrillicName,
} from "@/ui/lib/participantValidation";
import { schoolOption } from "@/ui/lib/schoolOption";
import type { PaymentStatus } from "@/core/entities/accommodation";

const NONE = "__none__";

const GUARDIAN_LABELS: Record<GuardianType, string> = {
  teacher: "Учител",
  parent: "Родител",
  other: "Друг придружител",
  standalone: "Сам (пълнолетен)",
};

const paymentOptions = (field: "accommodationStatus" | "transportAdvanceStatus") =>
  Object.fromEntries(
    paymentStatusesFor(field).map((status) => [status, PAYMENT_STATUS_LABELS[status]]),
  ) as Partial<Record<PaymentStatus, string>>;

const ROLES = Object.keys(ROLE_LABELS) as ParticipationRole[];

function Field({
  label,
  error,
  className,
  children,
}: {
  label: string;
  error?: string | null;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label>{label}</Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-lg border bg-card p-5">
      <h2 className="border-b pb-3 text-base font-semibold">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function ChoiceSelect<T extends string>({
  value,
  onChange,
  options,
  placeholder = "Изберете…",
}: {
  value: T | "";
  onChange: (value: T | "") => void;
  options: Partial<Record<T, string>>;
  placeholder?: string;
}) {
  return (
    <Select
      value={value || NONE}
      onValueChange={(v) => onChange(v === NONE ? "" : (v as T))}
    >
      <SelectTrigger className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>— Няма —</SelectItem>
        {(Object.entries(options) as [T, string][]).map(([v, label]) => (
          <SelectItem key={v} value={v}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const orNull = (value: string) => value.trim() || null;

/**
 * `Добави участник` — a desk registers a participant on the spot (legacy). The
 * account is found by exact e-mail or phone, otherwise created in Logto; the
 * participant starts confirmed. Reached from Участници and Регистратура
 * (`context="accommodation"`) and from the events participant list
 * (`context="events"`).
 */
export function AddParticipantPage({
  context,
}: {
  context: "accommodation" | "events";
}) {
  const { eventId, eventSlug } = useOperationalEvent();
  const navigate = useNavigate();
  const me = useMe();
  const categories = useCategories(eventId);
  const cities = useSchoolCities();
  const lookup = useLookupAccount(eventId);
  const create = useCreateParticipant(eventId);

  const mayMarkArrived = canMarkNewParticipantArrived(me.data);
  const mayWriteAdvance = canWritePayment(me.data, "transportAdvanceStatus");

  // Who they are. The account is found by e-mail or phone; a found account
  // keeps its own details (they can only be corrected in "Редактирай").
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [foundName, setFoundName] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [givenName, setGivenName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "">("");
  const [birthdate, setBirthdate] = useState("");

  const [role, setRole] = useState<ParticipationRole>("student");
  const [categoryId, setCategoryId] = useState("");
  const [categoryLabelId, setCategoryLabelId] = useState("");
  const [grade, setGrade] = useState("");
  const [settlement, setSettlement] = useState("");
  const [region, setRegion] = useState("");
  const [schoolId, setSchoolId] = useState("");

  const [transportationType, setTransportationType] = useState<
    TransportationType | ""
  >("");
  const [accommodationType, setAccommodationType] = useState<
    AccommodationType | ""
  >("");
  const [diet, setDiet] = useState<Diet | "">("");
  const [tshirtSize, setTshirtSize] = useState<TshirtSize | "">("");

  const [guardianType, setGuardianType] = useState<GuardianType | "">("teacher");
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");

  const [payerType, setPayerType] = useState("");
  const [transactionType, setTransactionType] = useState("");
  const [grantSource, setGrantSource] = useState("");
  const [invoice, setInvoice] = useState({
    name: "",
    eik: "",
    vat: "",
    mol: "",
    address: "",
  });
  const [accommodationStatus, setAccommodationStatus] = useState<
    PaymentStatus | ""
  >("");
  const [advanceStatus, setAdvanceStatus] = useState<PaymentStatus | "">("");
  const [note, setNote] = useState("");
  const [markArrived, setMarkArrived] = useState(false);

  const schools = useSchoolsByCity(settlement || undefined);
  const subcategories = useSubcategories(categoryId || undefined);

  const isStudent = role === "student";
  const isAdult = birthdate ? isAtLeastAge(birthdate, 18) : false;

  const grades = useMemo(() => {
    const set = new Set<number>();
    for (const sub of subcategories.data ?? []) {
      for (let g = sub.minGrade ?? 1; g <= (sub.maxGrade ?? 12); g += 1) {
        set.add(g);
      }
    }
    return [...set].sort((a, b) => a - b);
  }, [subcategories.data]);

  useEffect(() => {
    if (grade && grades.length > 0 && !grades.includes(Number(grade))) {
      setGrade("");
    }
  }, [grades, grade]);

  useEffect(() => {
    if (!isAdult && guardianType === "standalone") setGuardianType("teacher");
  }, [isAdult, guardianType]);

  async function search() {
    if (!email.trim() && !phone.trim()) {
      toast.error("Въведете имейл или телефон за проверка");
      return;
    }
    const result = await lookup.mutateAsync({
      email: email.trim() || undefined,
      phone: phone.trim() || undefined,
    });
    setSearched(true);
    if (!result.found) {
      setFoundName(null);
      toast.info("Няма намерен профил. Ще бъде създаден нов.");
      return;
    }
    const { profile } = result;
    setGivenName(profile.givenName ?? "");
    setMiddleName(profile.middleName ?? "");
    setFamilyName(profile.familyName ?? "");
    setBirthdate(profile.birthdate ?? "");
    if (profile.gender === "male" || profile.gender === "female") {
      setGender(profile.gender);
    }
    if (profile.email) setEmail(profile.email);
    if (profile.phone) setPhone(profile.phone);
    setFoundName(
      [profile.givenName, profile.middleName, profile.familyName]
        .filter(Boolean)
        .join(" ") || "Съществуващ профил",
    );
  }

  const errors = {
    givenName: validateSingleCyrillicName(givenName, "Име"),
    middleName: validateSingleCyrillicName(middleName, "Презиме"),
    familyName: validateSingleCyrillicName(familyName, "Фамилия"),
    gender: gender ? null : "Изберете пол",
    birthdate: validateBirthdateAndAge(birthdate, {
      isStudent,
      isStandaloneTravel: guardianType === "standalone",
    }),
    category: isStudent && !categoryId ? "Изберете категория" : null,
    categoryLabel: isStudent
      ? labelMissingMessage(categories.data ?? [], categoryId, categoryLabelId)
      : null,
    grade: isStudent && !grade ? "Изберете клас" : null,
    parentName:
      isStudent && parentName.trim() ? validateParentName(parentName) : null,
    parentPhone:
      isStudent && parentPhone.trim() ? validateBulgarianPhone(parentPhone) : null,
    guardianName:
      isStudent && guardianName.trim() ? validateParentName(guardianName) : null,
    guardianPhone:
      isStudent && guardianPhone.trim() ? validateBulgarianPhone(guardianPhone) : null,
  };
  const hasIdentifier = Boolean(email.trim() || phone.trim());
  // A bookmarked URL without the permission renders the form but cannot submit.
  const canSubmit =
    canAddParticipant(me.data) &&
    hasIdentifier &&
    Object.values(errors).every((error) => error === null) &&
    !create.isPending;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit || !gender) return;
    const payment = payerType
      ? toPaymentPayload(
          {
            all: {
              payerType,
              transactionType,
              grantSource,
              ...invoice,
            },
          },
          isStudent,
        )
      : undefined;
    const withParent = isStudent && guardianType !== "standalone";
    const withCompanion =
      isStudent && (guardianType === "teacher" || guardianType === "other");
    const input: DeskParticipantInput = {
      identifier: {
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
      },
      profile: {
        givenName: givenName.trim(),
        middleName: middleName.trim(),
        familyName: familyName.trim(),
        birthdate,
        gender,
      },
      form: {
        participationRole: role,
        categoryId: isStudent ? categoryId : null,
        categoryLabelId: isStudent
          ? labelToSend(categories.data ?? [], categoryId, categoryLabelId)
          : null,
        grade: isStudent && grade ? Number(grade) : null,
        schoolId: orNull(schoolId),
        region: orNull(region),
        settlement: orNull(settlement),
        transportationType: transportationType || null,
        accommodationType: accommodationType || null,
        diet: diet || null,
        tshirtSize: tshirtSize || null,
        guardianType: isStudent ? guardianType || null : null,
        parentName: withParent ? orNull(parentName) : null,
        parentPhoneNumber:
          withParent && parentPhone.trim()
            ? normalizePhoneNumber(parentPhone)
            : null,
        guardianName: withCompanion ? orNull(guardianName) : null,
        guardianPhoneNumber:
          withCompanion && guardianPhone.trim()
            ? normalizeGuardianPhone(guardianPhone)
            : null,
        ...(payment ? { payment } : {}),
      },
      note: note.trim() || undefined,
      markArrived: mayMarkArrived && markArrived ? true : undefined,
      payment:
        accommodationStatus || advanceStatus
          ? {
              ...(accommodationStatus ? { accommodationStatus } : {}),
              ...(advanceStatus ? { transportAdvanceStatus: advanceStatus } : {}),
            }
          : undefined,
    };
    try {
      await create.mutateAsync(input);
    } catch {
      return; // reported by the mutation
    }
    toast.success("Участникът е регистриран");
    if (context === "events") {
      navigate({
        to: "/events/$eventSlug/participants",
        params: { eventSlug },
      });
    } else {
      navigate({
        to: "/accommodation/$eventSlug/participants",
        params: { eventSlug },
      });
    }
  }

  const back =
    context === "events"
      ? { to: "/events/$eventSlug/participants" as const, label: "Участници" }
      : { to: "/accommodation/$eventSlug/participants" as const, label: "Участници" };
  const showInvoice = payerType === "company" || (payerType === "school" && !isStudent);
  const showTransaction =
    payerType !== "" && payerType !== "grant" && !(payerType === "school" && isStudent);

  return (
    <div className="w-full space-y-6 pb-16">
      <div className="flex flex-col gap-4 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="-ml-2 mb-1 text-muted-foreground hover:text-foreground"
          >
            <Link to={back.to} params={{ eventSlug }}>
              <ArrowLeft className="mr-1.5 size-4" />
              Обратно към {back.label}
            </Link>
          </Button>
          <PageTitle>Добавяне на участник</PageTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            Регистрация на терен. Телефонът и имейлът са входът на участника и
            след създаването не се променят от персонала.
          </p>
        </div>
        <Button type="submit" form="add-participant-form" disabled={!canSubmit}>
          {create.isPending ? (
            <Loader2 className="mr-2 size-4 animate-spin" />
          ) : (
            <UserPlus className="mr-2 size-4" />
          )}
          Създай участник
        </Button>
      </div>

      <form id="add-participant-form" onSubmit={submit} className="space-y-6">
        <Section title="Профил на участника">
          <Field label="Телефон">
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label="Имейл">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <div className="flex items-center gap-3 sm:col-span-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={lookup.isPending}
              onClick={() => void search()}
            >
              <Search className="mr-1.5 size-4" />
              Провери за профил
            </Button>
            <p className="text-xs text-muted-foreground">
              {foundName
                ? `Намерен профил: ${foundName}. Данните са попълнени от него.`
                : searched
                  ? "Няма профил — ще бъде създаден нов (нужни са и телефон, и имейл)."
                  : "Намира се по точен имейл или телефон."}
            </p>
          </div>
          <Field label="Име" error={givenName ? errors.givenName : null}>
            <Input value={givenName} onChange={(e) => setGivenName(e.target.value)} />
          </Field>
          <Field label="Презиме" error={middleName ? errors.middleName : null}>
            <Input value={middleName} onChange={(e) => setMiddleName(e.target.value)} />
          </Field>
          <Field label="Фамилия" error={familyName ? errors.familyName : null}>
            <Input value={familyName} onChange={(e) => setFamilyName(e.target.value)} />
          </Field>
          <Field label="Пол">
            <ChoiceSelect
              value={gender}
              onChange={setGender}
              options={{ male: "Мъж", female: "Жена" }}
            />
          </Field>
          <Field label="Дата на раждане" error={birthdate ? errors.birthdate : null}>
            <Input
              type="date"
              value={birthdate}
              onChange={(e) => setBirthdate(e.target.value)}
            />
          </Field>
        </Section>

        <Section title="Роля, училище и състезание">
          <Field label="Роля">
            <Select value={role} onValueChange={(v) => setRole(v as ParticipationRole)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Град">
            <Combobox
              value={settlement}
              onChange={(v) => {
                setSettlement(v);
                setSchoolId("");
                setRegion(
                  (cities.data ?? []).find((c) => c.settlement === v)?.region ?? "",
                );
              }}
              placeholder="Изберете град…"
              searchPlaceholder="Търсене на град…"
              options={(cities.data ?? []).map((c) => ({
                value: c.settlement,
                label: c.settlement,
              }))}
            />
          </Field>
          <Field label="Училище" className="sm:col-span-2">
            <Combobox
              value={schoolId}
              onChange={setSchoolId}
              disabled={!settlement || schools.isLoading}
              placeholder={settlement ? "Изберете училище…" : "Първо изберете град"}
              searchPlaceholder="Търсене на училище…"
              options={(schools.data ?? []).map((s) => schoolOption(s))}
            />
          </Field>
          {isStudent ? (
            <>
              <Field label="Категория" error={errors.category}>
                <Select
                  value={categoryId || NONE}
                  onValueChange={(v) => {
                    const next = v === NONE ? "" : v;
                    setCategoryId(next);
                    // A label belongs to one category: a new category clears the choice.
                    setCategoryLabelId(
                      labelAfterCategoryChange(
                        categories.data ?? [],
                        next,
                        categoryLabelId,
                      ),
                    );
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Изберете категория…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>— Няма —</SelectItem>
                    {mainCategories(categories.data ?? []).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {labelRequired(categories.data ?? [], categoryId) ? (
                <Field label="Етикет" error={errors.categoryLabel}>
                  <Select
                    value={categoryLabelId || NONE}
                    onValueChange={(v) => setCategoryLabelId(v === NONE ? "" : v)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Изберете етикет…" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>— Няма —</SelectItem>
                      {labelsOfCategory(categories.data ?? [], categoryId).map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : null}
              <Field label="Клас" error={errors.grade}>
                <Select
                  value={grade || NONE}
                  onValueChange={(v) => setGrade(v === NONE ? "" : v)}
                  disabled={!categoryId}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Изберете клас…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>— Няма —</SelectItem>
                    {grades.map((g) => (
                      <SelectItem key={g} value={String(g)}>
                        {g}. клас
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </>
          ) : role ? (
            <p className="text-sm text-muted-foreground sm:col-span-2">
              {NON_STUDENT_CATEGORY_HINT}
            </p>
          ) : null}
        </Section>

        <Section title="Транспорт, настаняване и хранене">
          <Field label="Транспорт">
            <ChoiceSelect
              value={transportationType}
              onChange={setTransportationType}
              options={TRANSPORT_LABELS}
            />
          </Field>
          <Field label="Настаняване">
            <ChoiceSelect
              value={accommodationType}
              onChange={setAccommodationType}
              options={ACCOMMODATION_TYPE_LABELS}
            />
          </Field>
          <Field label="Храна">
            <ChoiceSelect value={diet} onChange={setDiet} options={DIET_LABELS} />
          </Field>
          <Field label="Размер на тениска">
            <ChoiceSelect
              value={tshirtSize}
              onChange={setTshirtSize}
              options={TSHIRT_LABELS}
            />
          </Field>
        </Section>

        {isStudent ? (
          <Section title="Придружител и родител">
            <Field label="Пътува с">
              <ChoiceSelect
                value={guardianType}
                onChange={setGuardianType}
                options={
                  isAdult
                    ? GUARDIAN_LABELS
                    : { ...GUARDIAN_LABELS, standalone: undefined }
                }
              />
            </Field>
            <div className="hidden sm:block" />
            {guardianType !== "standalone" ? (
              <>
                <Field label="Родител (имена)" error={errors.parentName}>
                  <Input value={parentName} onChange={(e) => setParentName(e.target.value)} />
                </Field>
                <Field label="Родител (телефон)" error={errors.parentPhone}>
                  <Input value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} />
                </Field>
              </>
            ) : null}
            {guardianType === "teacher" || guardianType === "other" ? (
              <>
                <Field label="Придружител (имена)" error={errors.guardianName}>
                  <Input value={guardianName} onChange={(e) => setGuardianName(e.target.value)} />
                </Field>
                <Field label="Придружител (телефон)" error={errors.guardianPhone}>
                  <Input value={guardianPhone} onChange={(e) => setGuardianPhone(e.target.value)} />
                </Field>
              </>
            ) : null}
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Данните за родителя могат да се допълнят и по-късно от списъка.
            </p>
          </Section>
        ) : null}

        <Section title="Плащане">
          <Field label="Кой плаща">
            <ChoiceSelect value={payerType} onChange={setPayerType} options={PAYER_LABELS} />
          </Field>
          {showTransaction ? (
            <Field label="Метод на плащане">
              <ChoiceSelect
                value={transactionType}
                onChange={setTransactionType}
                options={TRANSACTION_LABELS}
              />
            </Field>
          ) : null}
          {payerType === "grant" ? (
            <Field label="Източник на стипендията">
              <Input value={grantSource} onChange={(e) => setGrantSource(e.target.value)} />
            </Field>
          ) : null}
          {showInvoice
            ? (
                [
                  ["name", "Фирма / училище"],
                  ["eik", "ЕИК"],
                  ["vat", "ДДС №"],
                  ["mol", "МОЛ"],
                  ["address", "Адрес"],
                ] as const
              ).map(([key, label]) => (
                <Field key={key} label={label}>
                  <Input
                    value={invoice[key]}
                    onChange={(e) =>
                      setInvoice((current) => ({ ...current, [key]: e.target.value }))
                    }
                  />
                </Field>
              ))
            : null}
          {mayWriteAdvance ? (
            <>
              <Field label="Платено настаняване">
                <ChoiceSelect
                  value={accommodationStatus}
                  onChange={setAccommodationStatus}
                  options={paymentOptions("accommodationStatus")}
                />
              </Field>
              <Field label="Платен транспорт (предварително)">
                <ChoiceSelect
                  value={advanceStatus}
                  onChange={setAdvanceStatus}
                  options={paymentOptions("transportAdvanceStatus")}
                />
              </Field>
            </>
          ) : null}
        </Section>

        <Section title="Бележка">
          <Field label="Бележка на персонала" className="sm:col-span-2">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
          </Field>
          {mayMarkArrived ? (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={markArrived}
                onChange={(e) => setMarkArrived(e.target.checked)}
              />
              Отбележи като пристигнал
            </label>
          ) : null}
        </Section>
      </form>
    </div>
  );
}
