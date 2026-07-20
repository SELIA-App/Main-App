import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { ChevronRight, LogIn } from "lucide-react";
import { toast } from "sonner";
import { useSubcategories } from "@/application/categories";
import { useEvents } from "@/application/events";
import {
  useCancelMyRegistration,
  useMyRegistration,
  useRegisterForEvent,
  useUpdateMyRegistration,
} from "@/application/registrations";
import { useSchoolCities } from "@/application/schools";
import {
  EVENT_STATUS_STYLES,
  PARTICIPATION_ROLE_LABELS,
  REGISTRATION_STATUS_COLORS,
  REGISTRATION_STATUS_LABELS,
  type RegistrationDto,
} from "@/core/entities";
import { useAuth } from "../hooks/useAuth";
import { PageHeader } from "../components/admin/PageHeader";
import { RegistrationLayout } from "../components/RegistrationLayout";
import { AccountSummary } from "../components/registration/AccountSummary";
import { BillingFields } from "../components/registration/fields/BillingFields";
import { LogisticsFields } from "../components/registration/fields/LogisticsFields";
import { ProfileFields } from "../components/registration/fields/ProfileFields";
import {
  buildPayload,
  clearDraft,
  loadDraft,
  saveDraft,
  STEP_LABELS,
  toValues,
  type Values,
} from "../components/registration/registrationForm";
import { Stepper } from "../components/registration/Stepper";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Form } from "../components/ui/form";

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
  const selectedEvent = (events.data ?? []).find((ev) => ev.id === eventId);

  return (
    <RegistrationLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Нова регистрация"
          title="Регистрация за събитие"
          description="Изберете събитие и попълнете стъпките. Можете да се върнете назад без да губите въведеното."
        />

        {!eventId ? (
          <div className="overflow-hidden rounded-xl border bg-card">
            {(events.data ?? []).length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">
                {events.isLoading ? "Зареждане…" : "Няма отворени събития."}
              </p>
            ) : (
              (events.data ?? []).map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    setEventId(ev.id);
                    setEditing(false);
                  }}
                  className="flex w-full items-center gap-4 border-b p-5 text-left transition-colors last:border-b-0 hover:bg-accent"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-lg font-bold">{ev.name}</div>
                  </div>
                  <Badge className={EVENT_STATUS_STYLES[ev.status]}>
                    {ev.status}
                  </Badge>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                </button>
              ))
            )}
          </div>
        ) : existing && !editing ? (
          <div className="rounded-xl border bg-card p-6">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-xl font-extrabold">Вие сте записани</h2>
              <Badge
                style={{ background: REGISTRATION_STATUS_COLORS[existing.status] }}
              >
                {REGISTRATION_STATUS_LABELS[existing.status]}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {PARTICIPATION_ROLE_LABELS[existing.participationRole]}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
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
              <Button variant="ghost" onClick={() => setEventId("")}>
                Смени събитие
              </Button>
            </div>
          </div>
        ) : (
          <RegistrationWizard
            key={eventId + (editing ? "-edit" : "")}
            eventId={eventId}
            eventName={selectedEvent?.name ?? "Събитие"}
            existing={editing ? existing : null}
            onSubmitted={() => setEditing(false)}
            onChangeEvent={() => {
              setEditing(false);
              setEventId("");
            }}
          />
        )}
      </div>
    </RegistrationLayout>
  );
}

function RegistrationWizard({
  eventId,
  eventName,
  existing,
  onSubmitted,
  onChangeEvent,
}: {
  eventId: string;
  eventName: string;
  existing: RegistrationDto | null;
  onSubmitted: () => void;
  onChangeEvent: () => void;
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
    defaultValues: existing
      ? toValues(existing)
      : (loadDraft(eventId) ?? toValues(null)),
  });
  const register = useRegisterForEvent(eventId);
  const updateMine = useUpdateMyRegistration(eventId);

  // buildPayload needs the city→region map and the category's grade brackets.
  const cities = useSchoolCities();
  const categoryId = form.watch("categoryId");
  const role = form.watch("participationRole");
  const subcategories = useSubcategories(
    role === "student" ? categoryId || undefined : undefined,
  );

  // Persist the in-progress form so a reload or the login round-trip doesn't
  // discard what the participant already typed. Editing an existing
  // registration is not drafted — it starts from the saved record.
  useEffect(() => {
    if (existing) return;
    const sub = form.watch((values) => saveDraft(eventId, values as Values));
    return () => sub.unsubscribe();
  }, [existing, eventId, form]);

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
    const payload = buildPayload(
      values,
      cities.data ?? [],
      subcategories.data ?? [],
    );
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
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-col sm:flex-row">
        <aside className="border-b p-6 sm:w-64 sm:shrink-0 sm:border-b-0 sm:border-r">
          <div className="mb-5 border-b pb-5">
            <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted-foreground">
              Събитие
            </div>
            <div className="mt-1 font-bold leading-tight">{eventName}</div>
            <button
              type="button"
              onClick={onChangeEvent}
              className="mt-2 text-sm font-semibold text-primary hover:underline"
            >
              Смени събитие
            </button>
          </div>
          <Stepper orientation="vertical" current={step} steps={STEP_LABELS} />
        </aside>

        <section className="min-w-0 flex-1 p-6">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(submit)} className="space-y-6">
              <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-primary">
                Стъпка {step + 1} от {STEP_LABELS.length}
              </div>

              {step === 0 && (
                <div className="space-y-3">
                  <h2 className="text-xl font-extrabold">Вход в акаунта</h2>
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

              {step === 1 && <ProfileFields form={form} eventId={eventId} />}
              {step === 2 && <LogisticsFields form={form} />}
              {step === 3 && <BillingFields form={form} />}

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
        </section>
      </div>
    </div>
  );
}
