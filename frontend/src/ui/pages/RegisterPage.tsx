import { useState } from "react";
import { useSubcategories } from "@/application/categories";
import { useCategories, useEvents } from "@/application/events";
import {
  useCancelMyRegistration,
  useMyRegistration,
  useRegisterForEvent,
  useUpdateMyRegistration,
} from "@/application/registrations";
import { useSchools } from "@/application/schools";
import {
  ACCOMMODATION_LABELS,
  BENEFACTOR_LABELS,
  DIET_LABELS,
  PARTICIPATION_ROLE_LABELS,
  TRANSPORTATION_LABELS,
  TSHIRT_SIZES,
  type RegistrationDto,
  type RegistrationForm,
} from "@/core/entities";
import { useAuth } from "../hooks/useAuth";
import { RegistrationLayout } from "../components/RegistrationLayout";
import { Field } from "../components/Field";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { Select } from "../components/ui/select";

const STATUS_COLORS: Record<string, string> = {
  pending: "var(--brand-gold)",
  confirmed: "var(--brand-green)",
  cancelled: "var(--brand-red)",
  waitlisted: "var(--brand-purple)",
};

function toForm(r: RegistrationDto): RegistrationForm {
  return {
    participationRole: r.participationRole,
    categoryId: r.categoryId,
    subcategoryId: r.subcategoryId,
    schoolId: r.schoolId,
    region: r.region,
    settlement: r.settlement,
    diet: r.diet,
    tshirtSize: r.tshirtSize,
    transportationType: r.transportationType,
    transportationDetails: r.transportationDetails,
    accommodationType: r.accommodationType,
    benefactorType: r.benefactorType,
    benefactorDetails: r.benefactorDetails,
    guardianSubject: r.guardianSubject,
  };
}

export function RegisterPage() {
  const { isAuthenticated, login } = useAuth();
  const events = useEvents();
  const openEvents = events.data ?? [];

  const [eventId, setEventId] = useState("");
  const categories = useCategories(eventId || undefined);
  const schools = useSchools();
  const myReg = useMyRegistration(eventId || undefined, isAuthenticated);

  const register = useRegisterForEvent(eventId);
  const updateMine = useUpdateMyRegistration(eventId);
  const cancelMine = useCancelMyRegistration(eventId);

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<RegistrationForm>({
    participationRole: "student",
  });
  const subcategories = useSubcategories(form.categoryId || undefined);

  const existing = isAuthenticated ? (myReg.data ?? null) : null;

  function set<K extends keyof RegistrationForm>(
    key: K,
    value: RegistrationForm[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function startEdit() {
    if (existing) setForm(toForm(existing));
    setEditing(true);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!eventId) return;
    if (!isAuthenticated) {
      login("/register");
      return;
    }
    if (existing) {
      updateMine.mutate(form, { onSuccess: () => setEditing(false) });
    } else {
      register.mutate(form);
    }
  }

  const categoryName = (id: string | null) =>
    id ? (categories.data?.find((c) => c.id === id)?.name ?? "—") : "—";
  const mutationError = (register.error ?? updateMine.error) as Error | null;

  return (
    <RegistrationLayout>
      <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">
          Регистрация за събитие
        </h1>
        <p className="text-muted-foreground">
          Изберете отворено събитие и се запишете. Можете да редактирате или
          откажете регистрацията си по-късно.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <Field label="Event" htmlFor="event">
            <Select
              id="event"
              value={eventId}
              onChange={(e) => {
                setEventId(e.target.value);
                setEditing(false);
              }}
            >
              <option value="">Select an event…</option>
              {openEvents.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name}
                </option>
              ))}
            </Select>
          </Field>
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
              {PARTICIPATION_ROLE_LABELS[existing.participationRole]} ·{" "}
              {categoryName(existing.categoryId)}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Button onClick={startEdit}>Редактиране</Button>
            <Button
              variant="outline"
              disabled={cancelMine.isPending}
              onClick={() => {
                if (window.confirm("Да откажем ли регистрацията за това събитие?")) {
                  cancelMine.mutate();
                }
              }}
            >
              {cancelMine.isPending ? "Отказване…" : "Откажи регистрацията"}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <form onSubmit={onSubmit} className="space-y-6">
          <Card>
            <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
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
                  {Object.entries(PARTICIPATION_ROLE_LABELS).map(
                    ([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ),
                  )}
                </Select>
              </Field>

              <Field label="Category" htmlFor="category">
                <Select
                  id="category"
                  value={form.categoryId ?? ""}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      categoryId: e.target.value || null,
                      subcategoryId: null,
                    }))
                  }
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

              <Field label="Grade group" htmlFor="subcategory">
                <Select
                  id="subcategory"
                  value={form.subcategoryId ?? ""}
                  onChange={(e) => set("subcategoryId", e.target.value || null)}
                  disabled={!form.categoryId || subcategories.isLoading}
                >
                  <option value="">—</option>
                  {(subcategories.data ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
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

              <Field label="Diet" htmlFor="diet">
                <Select
                  id="diet"
                  value={form.diet ?? ""}
                  onChange={(e) =>
                    set(
                      "diet",
                      (e.target.value || null) as RegistrationForm["diet"],
                    )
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

          {mutationError ? (
            <p className="text-sm font-medium text-destructive">
              {mutationError.message}
            </p>
          ) : null}

          <div className="flex items-center gap-2">
            <Button
              type="submit"
              size="lg"
              disabled={register.isPending || updateMine.isPending}
            >
              {!isAuthenticated
                ? "Вход за регистрация"
                : existing
                  ? updateMine.isPending
                    ? "Запазване…"
                    : "Запази промените"
                  : register.isPending
                    ? "Записване…"
                    : "Регистрирай се"}
            </Button>
            {editing ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setEditing(false)}
              >
                Отказ
              </Button>
            ) : null}
            {!isAuthenticated ? (
              <span className="text-sm text-muted-foreground">
                Разглеждайте свободно — вход при подаване.
              </span>
            ) : null}
          </div>
        </form>
      )}
      </div>
    </RegistrationLayout>
  );
}
