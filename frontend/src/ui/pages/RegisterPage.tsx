import { useState } from "react";
import { useLogto } from "@logto/react";
import { useCategories, useEvents } from "@/application/events";
import { useRegisterForEvent } from "@/application/registrations";
import { useSchools } from "@/application/schools";
import {
  ACCOMMODATION_LABELS,
  BENEFACTOR_LABELS,
  DIET_LABELS,
  PARTICIPATION_ROLE_LABELS,
  TRANSPORTATION_LABELS,
  TSHIRT_SIZES,
  type RegistrationForm,
} from "@/core/entities";
import { Field } from "../components/Field";
import { Button } from "../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Select } from "../components/ui/select";

export function RegisterPage() {
  return <RegistrationFormView />;
}

function RegistrationFormView() {
  const { isAuthenticated, signIn } = useLogto();
  const events = useEvents();
  const openEvents = events.data ?? [];

  const [eventId, setEventId] = useState("");
  const categories = useCategories(eventId || undefined);
  const schools = useSchools();
  const register = useRegisterForEvent(eventId);

  const [form, setForm] = useState<RegistrationForm>({
    participationRole: "student",
  });

  function set<K extends keyof RegistrationForm>(
    key: K,
    value: RegistrationForm[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!eventId) return;
    if (!isAuthenticated) {
      signIn(`${window.location.origin}/callback`);
      return;
    }
    register.mutate(form);
  }

  if (register.isSuccess) {
    return (
      <Card className="mx-auto max-w-md">
        <CardHeader>
          <CardTitle>You're registered! 🎉</CardTitle>
          <CardDescription>
            Registration {register.data.id.slice(0, 8)} — status{" "}
            {register.data.status}.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">
          Event registration
        </h1>
        <p className="text-muted-foreground">
          Enroll yourself in an open event.
        </p>
      </div>

      <Card>
        <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Event" htmlFor="event">
              <Select
                id="event"
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                required
              >
                <option value="">Select an event…</option>
                {openEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Role" htmlFor="role">
            <Select
              id="role"
              value={form.participationRole}
              onChange={(e) =>
                set(
                  "participationRole",
                  e.target.value as RegistrationForm["participationRole"],
                )
              }
            >
              {Object.entries(PARTICIPATION_ROLE_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Category" htmlFor="category">
            <Select
              id="category"
              value={form.categoryId ?? ""}
              onChange={(e) => set("categoryId", e.target.value || null)}
              disabled={!eventId || categories.isLoading}
            >
              <option value="">—</option>
              {(categories.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="School" htmlFor="school">
            <Select
              id="school"
              value={form.schoolId ?? ""}
              onChange={(e) => set("schoolId", e.target.value || null)}
            >
              <option value="">—</option>
              {(schools.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.settlement})
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Grade / class" htmlFor="grade">
            <Input
              id="grade"
              value={form.grade ?? ""}
              onChange={(e) => set("grade", e.target.value || null)}
              placeholder="e.g. 11"
            />
          </Field>

          <Field label="Diet" htmlFor="diet">
            <Select
              id="diet"
              value={form.diet ?? ""}
              onChange={(e) =>
                set("diet", (e.target.value || null) as RegistrationForm["diet"])
              }
            >
              <option value="">—</option>
              {Object.entries(DIET_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="T-shirt size" htmlFor="size">
            <Select
              id="size"
              value={form.tshirtSize ?? ""}
              onChange={(e) =>
                set(
                  "tshirtSize",
                  (e.target.value || null) as RegistrationForm["tshirtSize"],
                )
              }
            >
              <option value="">—</option>
              {TSHIRT_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s.toUpperCase()}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Transport" htmlFor="transport">
            <Select
              id="transport"
              value={form.transportationType ?? ""}
              onChange={(e) =>
                set(
                  "transportationType",
                  (e.target.value ||
                    null) as RegistrationForm["transportationType"],
                )
              }
            >
              <option value="">—</option>
              {Object.entries(TRANSPORTATION_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Accommodation" htmlFor="accommodation">
            <Select
              id="accommodation"
              value={form.accommodationType ?? ""}
              onChange={(e) =>
                set(
                  "accommodationType",
                  (e.target.value ||
                    null) as RegistrationForm["accommodationType"],
                )
              }
            >
              <option value="">—</option>
              {Object.entries(ACCOMMODATION_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Who pays" htmlFor="benefactor">
            <Select
              id="benefactor"
              value={form.benefactorType ?? ""}
              onChange={(e) =>
                set(
                  "benefactorType",
                  (e.target.value ||
                    null) as RegistrationForm["benefactorType"],
                )
              }
            >
              <option value="">—</option>
              {Object.entries(BENEFACTOR_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </CardContent>
      </Card>

      {register.isError ? (
        <p className="text-sm font-medium text-destructive">
          {(register.error as Error).message}
        </p>
      ) : null}

      <div className="space-y-2">
        <Button type="submit" size="lg" disabled={!eventId || register.isPending}>
          {!isAuthenticated
            ? "Sign in to register"
            : register.isPending
              ? "Registering…"
              : "Register"}
        </Button>
        {!isAuthenticated ? (
          <p className="text-sm text-muted-foreground">
            Browse freely — you'll sign in (or create an account) to submit.
          </p>
        ) : null}
      </div>
    </form>
  );
}
