import { useState, type ComponentType } from "react";
import { Calendar, CheckCircle2, Layers, LogIn, Plus } from "lucide-react";
import {
  useSubcategories,
  useCreateSubcategory,
  useDeleteSubcategory,
  useDeleteCategory,
  useUpdateCategory,
} from "@/application/categories";
import {
  useAdminEvents,
  useCreateEvent,
  useDeleteEvent,
  useUpdateEvent,
} from "@/application/events";
import {
  useCreateCategory,
  useCreateEventType,
  useDeleteEventType,
  useEventTypes,
  useTypeCategories,
  useUpdateEventType,
} from "@/application/eventTypes";
import { isAdmin, useMe } from "@/application/me";
import {
  useAdminUpdateRegistration,
  useEventParticipants,
} from "@/application/registrations";
import { useCategories } from "@/application/events";
import {
  CATEGORY_COLORS,
  PARTICIPATION_ROLE_LABELS,
  type EventDto,
  type EventStatus,
  type RegistrationStatus,
} from "@/core/entities";
import type { CreateEventInput } from "@/core/ports";
import {
  formatDateTime,
  fromDateTimeLocal,
  toDateTimeLocal,
} from "@/lib/datetime";
import { cn } from "@/lib/utils";
import { Field } from "../components/Field";
import { useAuth } from "../hooks/useAuth";
import { AdminLayout, type AdminSection } from "../components/AdminLayout";
import { Badge } from "../components/ui/badge";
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

const STATUSES: EventStatus[] = ["draft", "open", "closed"];
const REGISTRATION_STATUSES: RegistrationStatus[] = [
  "pending",
  "confirmed",
  "cancelled",
  "waitlisted",
];

export function AdminPage() {
  const [section, setSection] = useState<AdminSection>("overview");
  const { isAuthenticated, login } = useAuth();
  const me = useMe(isAuthenticated);

  if (!isAuthenticated) {
    return (
      <AdminLayout section={section} onSection={setSection} showNav={false}>
        <Card className="mx-auto max-w-md">
          <CardHeader>
            <CardTitle>Administrator sign in</CardTitle>
            <CardDescription>
              This console is restricted to organizers. Sign in with an admin
              account to continue.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => login("/admin")}>
              <LogIn className="h-4 w-4" /> Sign in
            </Button>
          </CardContent>
        </Card>
      </AdminLayout>
    );
  }

  if (me.isLoading) {
    return (
      <AdminLayout section={section} onSection={setSection} showNav={false}>
        <p className="text-muted-foreground">Loading…</p>
      </AdminLayout>
    );
  }

  if (!isAdmin(me.data)) {
    return (
      <AdminLayout section={section} onSection={setSection} showNav={false}>
        <Card className="mx-auto max-w-md border-destructive">
          <CardHeader>
            <CardTitle>Not authorized</CardTitle>
            <CardDescription>
              Your account lacks the admin role (manage:events /
              manage:registrations). Assign it in the Logto console.
            </CardDescription>
          </CardHeader>
        </Card>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout section={section} onSection={setSection}>
      <AdminDashboard section={section} onSection={setSection} />
    </AdminLayout>
  );
}

function AdminDashboard({
  section,
  onSection,
}: {
  section: AdminSection;
  onSection: (s: AdminSection) => void;
}) {
  const events = useAdminEvents();
  const [editing, setEditing] = useState<EventDto | null>(null);
  const [manageId, setManageId] = useState("");

  const openParticipants = (id: string) => {
    setManageId(id);
    onSection("participants");
  };

  if (section === "overview") {
    return (
      <OverviewSection
        events={events.data ?? []}
        loading={events.isLoading}
        onSection={onSection}
      />
    );
  }

  if (section === "catalog") {
    return <EventTypesCard />;
  }

  if (section === "participants") {
    return (
      <ParticipantsSection
        events={events.data ?? []}
        selectedId={manageId}
        onSelect={setManageId}
      />
    );
  }

  // events
  return (
    <div className="space-y-6">
      {editing ? (
        <EditEventCard event={editing} onDone={() => setEditing(null)} />
      ) : (
        <CreateEventCard />
      )}

      <EventsCard
        events={events.data ?? []}
        loading={events.isLoading}
        onEdit={setEditing}
        onManage={openParticipants}
        manageId={manageId}
      />
    </div>
  );
}

// --- Overview -----------------------------------------------------------------

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number | string;
  icon: ComponentType<{ className?: string }>;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">
          {label}
        </span>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className="mt-2 text-3xl font-extrabold tracking-tight">{value}</div>
    </Card>
  );
}

function OverviewSection({
  events,
  loading,
  onSection,
}: {
  events: EventDto[];
  loading: boolean;
  onSection: (s: AdminSection) => void;
}) {
  const types = useEventTypes();
  const openCount = events.filter((e) => e.status === "open").length;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Total events"
          value={loading ? "…" : events.length}
          icon={Calendar}
        />
        <StatCard label="Open now" value={loading ? "…" : openCount} icon={CheckCircle2} />
        <StatCard
          label="Event types"
          value={types.isLoading ? "…" : (types.data?.length ?? 0)}
          icon={Layers}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Quick actions</CardTitle>
          <CardDescription>Jump into a management area.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button onClick={() => onSection("events")}>
            <Plus className="h-4 w-4" /> Create event
          </Button>
          <Button variant="outline" onClick={() => onSection("catalog")}>
            <Layers className="h-4 w-4" /> Manage catalog
          </Button>
          <Button variant="outline" onClick={() => onSection("participants")}>
            View participants
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

// --- Participants section -----------------------------------------------------

function ParticipantsSection({
  events,
  selectedId,
  onSelect,
}: {
  events: EventDto[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-6">
          <Field label="Event" htmlFor="participants-event">
            <Select
              id="participants-event"
              value={selectedId}
              onChange={(e) => onSelect(e.target.value)}
            >
              <option value="">Select an event…</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name}
                </option>
              ))}
            </Select>
          </Field>
        </CardContent>
      </Card>

      {selectedId ? (
        <ParticipantsCard eventId={selectedId} />
      ) : (
        <p className="text-sm text-muted-foreground">
          Pick an event to see who registered.
        </p>
      )}
    </div>
  );
}

// --- Event types → categories → subcategories --------------------------------

function EventTypesCard() {
  const types = useEventTypes();
  const createType = useCreateEventType();
  const updateType = useUpdateEventType();
  const deleteType = useDeleteEventType();
  const [name, setName] = useState("");
  const [selectedTypeId, setSelectedTypeId] = useState("");

  return (
    <Card>
      <CardHeader>
        <CardTitle>Event types</CardTitle>
        <CardDescription>
          Categories and grade groups are defined per type and reused across
          editions.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          {(types.data ?? []).map((t) => (
            <div key={t.id} className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={selectedTypeId === t.id ? "default" : "outline"}
                onClick={() =>
                  setSelectedTypeId(selectedTypeId === t.id ? "" : t.id)
                }
              >
                {t.name}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const next = window.prompt("Rename event type", t.name);
                  if (next && next !== t.name) {
                    updateType.mutate({ id: t.id, input: { name: next } });
                  }
                }}
              >
                Rename
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (
                    window.confirm(
                      `Delete "${t.name}" and all its categories?`,
                    )
                  ) {
                    deleteType.mutate(t.id);
                    if (selectedTypeId === t.id) setSelectedTypeId("");
                  }
                }}
              >
                Delete
              </Button>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            createType.mutate({ name }, { onSuccess: () => setName("") });
          }}
          className="flex gap-2"
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New event type"
            required
          />
          <Button type="submit" disabled={createType.isPending}>
            Add type
          </Button>
        </form>

        {selectedTypeId ? <TypeCategories typeId={selectedTypeId} /> : null}
      </CardContent>
    </Card>
  );
}

function TypeCategories({ typeId }: { typeId: string }) {
  const categories = useTypeCategories(typeId);
  const createCategory = useCreateCategory(typeId);
  const updateCategory = useUpdateCategory(typeId);
  const deleteCategory = useDeleteCategory(typeId);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [template, setTemplate] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    let scoreTemplate: Record<string, unknown> | null = null;
    if (template.trim()) {
      try {
        scoreTemplate = JSON.parse(template);
      } catch {
        window.alert("Score template must be valid JSON");
        return;
      }
    }
    createCategory.mutate(
      { name, slug, scoreTemplate },
      {
        onSuccess: () => {
          setName("");
          setSlug("");
          setTemplate("");
        },
      },
    );
  }

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <h4 className="font-semibold">Categories</h4>
      <div className="space-y-2">
        {(categories.data ?? []).map((c, i) => (
          <div key={c.id} className="flex flex-wrap items-center gap-2">
            <Badge
              style={{ background: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }}
            >
              {c.name}
            </Badge>
            {c.scoreTemplate ? (
              <span className="text-xs text-muted-foreground">scored</span>
            ) : null}
            <Button
              size="sm"
              variant={selectedCategoryId === c.id ? "default" : "outline"}
              onClick={() =>
                setSelectedCategoryId(
                  selectedCategoryId === c.id ? "" : c.id,
                )
              }
            >
              Grades
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const next = window.prompt("Rename category", c.name);
                if (next && next !== c.name) {
                  updateCategory.mutate({ id: c.id, input: { name: next } });
                }
              }}
            >
              Rename
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (window.confirm(`Delete category "${c.name}"?`)) {
                  deleteCategory.mutate(c.id);
                }
              }}
            >
              Delete
            </Button>
          </div>
        ))}
      </div>

      <form onSubmit={submit} className="grid gap-2 sm:grid-cols-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Category name"
          required
        />
        <Input
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          placeholder="slug"
          required
        />
        <textarea
          className={cn(
            "min-h-16 rounded-lg border bg-background px-3 py-2 text-sm sm:col-span-2",
          )}
          value={template}
          onChange={(e) => setTemplate(e.target.value)}
          placeholder='Score template JSON (optional), e.g. {"factors":{...}}'
        />
        <div className="sm:col-span-2">
          <Button type="submit" disabled={createCategory.isPending}>
            Add category
          </Button>
        </div>
      </form>

      {selectedCategoryId ? (
        <CategorySubcategories categoryId={selectedCategoryId} />
      ) : null}
    </div>
  );
}

function CategorySubcategories({ categoryId }: { categoryId: string }) {
  const subcategories = useSubcategories(categoryId);
  const createSub = useCreateSubcategory(categoryId);
  const deleteSub = useDeleteSubcategory(categoryId);
  const [name, setName] = useState("");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    createSub.mutate(
      {
        name,
        minGrade: min ? Number(min) : null,
        maxGrade: max ? Number(max) : null,
      },
      {
        onSuccess: () => {
          setName("");
          setMin("");
          setMax("");
        },
      },
    );
  }

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <h5 className="text-sm font-semibold">Grade groups</h5>
      <div className="flex flex-wrap gap-2">
        {(subcategories.data ?? []).map((s) => (
          <span
            key={s.id}
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs"
          >
            {s.name}
            <button
              type="button"
              className="font-bold text-destructive"
              onClick={() => {
                if (window.confirm(`Delete "${s.name}"?`)) deleteSub.mutate(s.id);
              }}
            >
              ×
            </button>
          </span>
        ))}
        {subcategories.data?.length === 0 ? (
          <span className="text-xs text-muted-foreground">None yet.</span>
        ) : null}
      </div>
      <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
        <Input
          className="w-40"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="8–9 клас"
          required
        />
        <Input
          className="w-20"
          type="number"
          value={min}
          onChange={(e) => setMin(e.target.value)}
          placeholder="min"
        />
        <Input
          className="w-20"
          type="number"
          value={max}
          onChange={(e) => setMax(e.target.value)}
          placeholder="max"
        />
        <Button type="submit" size="sm" disabled={createSub.isPending}>
          Add
        </Button>
      </form>
    </div>
  );
}

// --- Event create/edit --------------------------------------------------------

function EventForm({
  initial,
  submitLabel,
  pending,
  error,
  onSubmit,
}: {
  initial?: EventDto;
  submitLabel: string;
  pending: boolean;
  error?: string;
  onSubmit: (input: CreateEventInput) => void;
}) {
  const types = useEventTypes();
  const [name, setName] = useState(initial?.name ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [eventTypeId, setEventTypeId] = useState(initial?.eventTypeId ?? "");
  const [status, setStatus] = useState<EventStatus>(initial?.status ?? "draft");
  const [startsAt, setStartsAt] = useState(toDateTimeLocal(initial?.startsAt));
  const [endsAt, setEndsAt] = useState(toDateTimeLocal(initial?.endsAt));
  const [opensAt, setOpensAt] = useState(
    toDateTimeLocal(initial?.registrationOpensAt),
  );
  const [closesAt, setClosesAt] = useState(
    toDateTimeLocal(initial?.registrationClosesAt),
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const s = fromDateTimeLocal(startsAt);
    const en = fromDateTimeLocal(endsAt);
    if (!s || !en) return;
    onSubmit({
      name,
      slug,
      eventTypeId: eventTypeId || null,
      status,
      startsAt: s,
      endsAt: en,
      registrationOpensAt: fromDateTimeLocal(opensAt) ?? null,
      registrationClosesAt: fromDateTimeLocal(closesAt) ?? null,
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <Field label="Name">
        <Input value={name} onChange={(e) => setName(e.target.value)} required />
      </Field>
      <Field label="Slug">
        <Input
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          placeholder="selia-it-2026"
          required
        />
      </Field>
      <Field label="Event type">
        <Select
          value={eventTypeId}
          onChange={(e) => setEventTypeId(e.target.value)}
        >
          <option value="">—</option>
          {(types.data ?? []).map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Status">
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value as EventStatus)}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Starts at">
        <Input
          type="datetime-local"
          value={startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
          required
        />
      </Field>
      <Field label="Ends at">
        <Input
          type="datetime-local"
          value={endsAt}
          onChange={(e) => setEndsAt(e.target.value)}
          required
        />
      </Field>
      <Field label="Registration opens" hint="optional">
        <Input
          type="datetime-local"
          value={opensAt}
          onChange={(e) => setOpensAt(e.target.value)}
        />
      </Field>
      <Field label="Registration closes" hint="optional">
        <Input
          type="datetime-local"
          value={closesAt}
          onChange={(e) => setClosesAt(e.target.value)}
        />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {submitLabel}
        </Button>
        {error ? (
          <span className="text-sm text-destructive">{error}</span>
        ) : null}
      </div>
    </form>
  );
}

function CreateEventCard() {
  const create = useCreateEvent();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Create event</CardTitle>
        <CardDescription>
          Start and end date/time are required. Pick a type so its categories
          apply.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <EventForm
          key={create.isSuccess ? "created" : "new"}
          submitLabel={create.isPending ? "Creating…" : "Create event"}
          pending={create.isPending}
          error={create.isError ? (create.error as Error).message : undefined}
          onSubmit={(input) => create.mutate(input)}
        />
      </CardContent>
    </Card>
  );
}

function EditEventCard({
  event,
  onDone,
}: {
  event: EventDto;
  onDone: () => void;
}) {
  const update = useUpdateEvent();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Edit event: {event.name}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <EventForm
          initial={event}
          submitLabel={update.isPending ? "Saving…" : "Save changes"}
          pending={update.isPending}
          error={update.isError ? (update.error as Error).message : undefined}
          onSubmit={(input) =>
            update.mutate({ id: event.id, input }, { onSuccess: onDone })
          }
        />
        <Button variant="ghost" size="sm" onClick={onDone}>
          Cancel
        </Button>
      </CardContent>
    </Card>
  );
}

function EventsCard({
  events,
  loading,
  onEdit,
  onManage,
  manageId,
}: {
  events: EventDto[];
  loading: boolean;
  onEdit: (event: EventDto) => void;
  onManage: (id: string) => void;
  manageId: string;
}) {
  const update = useUpdateEvent();
  const remove = useDeleteEvent();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Events</CardTitle>
        <CardDescription>{events.length} total</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Name</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Runs</th>
                  <th className="py-2 pr-4 font-medium">Registration</th>
                  <th className="py-2 pr-4 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev.id} className="border-b align-top">
                    <td className="py-2 pr-4 font-medium">{ev.name}</td>
                    <td className="py-2 pr-4">
                      <Select
                        className="h-8 w-28"
                        value={ev.status}
                        onChange={(e) =>
                          update.mutate({
                            id: ev.id,
                            input: { status: e.target.value as EventStatus },
                          })
                        }
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className="py-2 pr-4 text-muted-foreground">
                      {formatDateTime(ev.startsAt)}
                      <br />→ {formatDateTime(ev.endsAt)}
                    </td>
                    <td className="py-2 pr-4 text-muted-foreground">
                      {formatDateTime(ev.registrationOpensAt)}
                      <br />→ {formatDateTime(ev.registrationClosesAt)}
                    </td>
                    <td className="py-2 pr-4">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant={manageId === ev.id ? "default" : "outline"}
                          onClick={() => onManage(ev.id)}
                        >
                          Participants
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onEdit(ev)}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Delete "${ev.name}" and all its registrations?`,
                              )
                            ) {
                              remove.mutate(ev.id);
                            }
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ParticipantsCard({ eventId }: { eventId: string }) {
  const participants = useEventParticipants(eventId);
  const categories = useCategories(eventId);
  const update = useAdminUpdateRegistration(eventId);
  const categoryName = (id: string | null) =>
    id ? (categories.data?.find((c) => c.id === id)?.name ?? "—") : "—";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Participants</CardTitle>
        <CardDescription>
          {participants.data?.length ?? 0} registered
        </CardDescription>
      </CardHeader>
      <CardContent>
        {participants.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Name</th>
                  <th className="py-2 pr-4 font-medium">Email</th>
                  <th className="py-2 pr-4 font-medium">Role</th>
                  <th className="py-2 pr-4 font-medium">Category</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Attended</th>
                </tr>
              </thead>
              <tbody>
                {(participants.data ?? []).map(({ registration, participant }) => (
                  <tr key={registration.id} className="border-b">
                    <td className="py-2 pr-4">
                      {participant?.name ??
                        participant?.username ??
                        registration.logtoSubject}
                    </td>
                    <td className="py-2 pr-4 text-muted-foreground">
                      {participant?.email ?? "—"}
                    </td>
                    <td className="py-2 pr-4">
                      {PARTICIPATION_ROLE_LABELS[registration.participationRole]}
                    </td>
                    <td className="py-2 pr-4">
                      {categoryName(registration.categoryId)}
                    </td>
                    <td className="py-2 pr-4">
                      <Select
                        className="h-8 w-32"
                        value={registration.status}
                        onChange={(e) =>
                          update.mutate({
                            id: registration.id,
                            input: {
                              status: e.target.value as RegistrationStatus,
                            },
                          })
                        }
                      >
                        {REGISTRATION_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className="py-2 pr-4">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[var(--primary)]"
                        checked={registration.attended}
                        onChange={(e) =>
                          update.mutate({
                            id: registration.id,
                            input: { attended: e.target.checked },
                          })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
