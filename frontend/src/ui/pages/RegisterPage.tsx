import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { ChevronRight, LogIn } from "lucide-react";
import { toast } from "sonner";
import { useSubcategories } from "@/application/categories";
import { useEvents } from "@/application/events";
import {
  useMyRegistration,
  useMyRegistrations,
  useRegisterForEvent,
} from "@/application/registrations";
import { useSchoolCities } from "@/application/schools";
import {
  EVENT_STATUS_STYLES,
  REGISTRATION_STATUS_LABELS,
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
  buildSteps,
  clearDraft,
  loadDraft,
  PAYMENT_STEP_LABEL,
  saveDraft,
  STEP_LABELS,
  toValues,
  type Values,
} from "../components/registration/registrationForm";
import { registrationStatusBadgeVariant } from "../components/registration/statusBadge";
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
  const navigate = useNavigate();
  const events = useEvents();
  const [eventId, setEventId] = useState("");
  const myReg = useMyRegistration(eventId || undefined, isAuthenticated);
  const myRegs = useMyRegistrations(isAuthenticated);
  const regByEvent = new Map(
    myRegs.data.map(({ event, registration }) => [event.id, registration]),
  );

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

  // Already registered for the chosen event → view/edit it on the detail page.
  const existing = isAuthenticated ? (myReg.data ?? null) : null;
  useEffect(() => {
    if (eventId && existing) {
      navigate({ to: "/me/$eventId", params: { eventId }, replace: true });
    }
  }, [eventId, existing, navigate]);

  const selectedEvent = (events.data ?? []).find((ev) => ev.id === eventId);
  const showWizard = eventId && !existing;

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
              // Events you can still register for come first; ones you're
              // already registered for sink to the bottom, clearly marked.
              [...(events.data ?? [])]
                .sort(
                  (a, b) =>
                    Number(regByEvent.has(a.id)) - Number(regByEvent.has(b.id)),
                )
                .map((ev) => {
                  const reg = regByEvent.get(ev.id);
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() =>
                        reg
                          ? navigate({
                              to: "/me/$eventId",
                              params: { eventId: ev.id },
                            })
                          : setEventId(ev.id)
                      }
                      className="flex w-full items-center gap-4 border-b p-5 text-left transition-colors last:border-b-0 hover:bg-accent"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-lg font-bold">{ev.name}</div>
                        {reg ? (
                          <div className="mt-0.5 text-sm text-muted-foreground">
                            Вече сте записан(а) — вижте регистрацията
                          </div>
                        ) : null}
                      </div>
                      {reg ? (
                        <Badge variant={registrationStatusBadgeVariant(reg.status)}>
                          {REGISTRATION_STATUS_LABELS[reg.status]}
                        </Badge>
                      ) : (
                        <Badge className={EVENT_STATUS_STYLES[ev.status]}>
                          {ev.status}
                        </Badge>
                      )}
                      <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                    </button>
                  );
                })
            )}
          </div>
        ) : showWizard ? (
          <RegistrationWizard
            key={eventId}
            eventId={eventId}
            eventName={selectedEvent?.name ?? "Събитие"}
            onChangeEvent={() => setEventId("")}
          />
        ) : null}
      </div>
    </RegistrationLayout>
  );
}

function RegistrationWizard({
  eventId,
  eventName,
  onChangeEvent,
}: {
  eventId: string;
  eventName: string;
  onChangeEvent: () => void;
}) {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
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

  // A fresh registration restores any in-progress draft for this event.
  const form = useForm<Values>({
    defaultValues: loadDraft(eventId) ?? toValues(null),
  });
  const register = useRegisterForEvent(eventId);

  // buildPayload needs the city→region map and the category's grade brackets.
  const cities = useSchoolCities();
  const categoryId = form.watch("categoryId");
  const role = form.watch("participationRole");
  const accommodation = form.watch("accommodationType");
  const subcategories = useSubcategories(
    role === "student" ? categoryId || undefined : undefined,
  );

  // Own-accommodation registrations have nothing to pay, so the payment step
  // drops out of the wizard entirely rather than showing an empty form.
  const steps = buildSteps(accommodation);
  const lastStep = steps.length - 1;

  // Switching to own accommodation while standing on the payment step would
  // leave `step` past the end of the (now shorter) wizard.
  useEffect(() => {
    setStep((s) => Math.min(s, steps.length - 1));
  }, [steps.length]);

  // Persist the in-progress form so a reload or the login round-trip doesn't
  // discard what the participant already typed.
  useEffect(() => {
    const sub = form.watch((values) => saveDraft(eventId, values as Values));
    return () => sub.unsubscribe();
  }, [eventId, form]);

  const fieldsByStep: Record<string, (keyof Values)[]> = {
    Вход: [],
    Профил: ["city", "participationRole", "schoolId", "categoryId", "grade"],
    Детайли: ["tshirtSize", "accommodationType", "transportationType", "diet"],
    [PAYMENT_STEP_LABEL]: [
      "benefactorType",
      "benefactorEik",
      "benefactorCompanyName",
    ],
  };

  async function next() {
    const ok = await form.trigger(fieldsByStep[steps[step]] ?? []);
    if (ok) setStep((s) => Math.min(s + 1, lastStep));
  }

  function submit(values: Values) {
    const payload = buildPayload(
      values,
      cities.data ?? [],
      subcategories.data ?? [],
    );
    register.mutate(payload, {
      onSuccess: () => {
        clearDraft(eventId);
        toast.success("Успешна регистрация");
        navigate({ to: "/me/$eventId", params: { eventId } });
      },
      onError: (e: unknown) =>
        toast.error(e instanceof Error ? e.message : "Възникна грешка"),
    });
  }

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
          <Stepper orientation="vertical" current={step} steps={steps} />
        </aside>

        <section className="min-w-0 flex-1 p-6">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(submit)} className="space-y-6">
              <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-primary">
                Стъпка {step + 1} от {steps.length}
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
                {step < lastStep ? (
                  <Button
                    type="button"
                    onClick={next}
                    disabled={step === 0 && !isAuthenticated}
                  >
                    Напред
                  </Button>
                ) : (
                  <Button type="submit" disabled={register.isPending}>
                    {register.isPending ? "Изпращане…" : "Завърши регистрацията"}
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
