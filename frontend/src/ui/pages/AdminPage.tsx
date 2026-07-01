import { useState } from "react";
import {
  useAdminEvents,
  useCategories,
  useCreateCategory,
  useCreateEvent,
  useDeleteEvent,
  useUpdateEvent,
} from "@/application/events";
import { isAdmin, useMe } from "@/application/me";
import { useEventParticipants } from "@/application/registrations";
import {
  CATEGORY_COLORS,
  PARTICIPATION_ROLE_LABELS,
  type EventDto,
  type EventStatus,
} from "@/core/entities";
import type { CreateEventInput } from "@/core/ports";
import {
  fromDateTimeLocal,
  formatDateTime,
  toDateTimeLocal,
} from "@/lib/datetime";
import { Field } from "../components/Field";
import { useAuth } from "../hooks/useAuth";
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

export function AdminPage() {
  const { isAuthenticated, login } = useAuth();
  const me = useMe(isAuthenticated);

  if (!isAuthenticated) {
    return (
      <Card className="mx-auto max-w-md">
        <CardHeader>
          <CardTitle>Admin sign in</CardTitle>
          <CardDescription>Sign in with an admin account.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={() => login("/admin")}>Sign in</Button>
        </CardContent>
      </Card>
    );
  }

  if (me.isLoading) {
    return <p className="text-muted-foreground">Loading…</p>;
  }

  if (!isAdmin(me.data)) {
    return (
      <Card className="mx-auto max-w-md border-destructive">
        <CardHeader>
          <CardTitle>Not authorized</CardTitle>
          <CardDescription>
            Your account lacks the admin role (manage:events /
            manage:registrations). Assign it in the Logto console.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return <AdminDashboard />;
}

function AdminDashboard() {
  const events = useAdminEvents();
  const [editing, setEditing] = useState<EventDto | null>(null);
  const [manageId, setManageId] = useState("");

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-extrabold tracking-tight">Admin</h1>

      {editing ? (
        <EditEventCard event={editing} onDone={() => setEditing(null)} />
      ) : (
        <CreateEventCard />
      )}

      <EventsCard
        events={events.data ?? []}
        loading={events.isLoading}
        onEdit={setEditing}
        onManage={setManageId}
        manageId={manageId}
      />

      {manageId ? (
        <>
          <CategoriesCard eventId={manageId} />
          <ParticipantsCard eventId={manageId} />
        </>
      ) : null}
    </div>
  );
}

/** Shared create/edit form. Times are entered in local tz, stored as UTC. */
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
  const [name, setName] = useState(initial?.name ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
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
          placeholder="selia-2026"
          required
        />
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
      <div className="hidden sm:block" />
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
        <CardDescription>Start and end date/time are required.</CardDescription>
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
                          Manage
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
                                `Delete "${ev.name}" and all its categories and registrations?`,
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

function CategoriesCard({ eventId }: { eventId: string }) {
  const categories = useCategories(eventId);
  const createCategory = useCreateCategory(eventId);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    createCategory.mutate(
      { name, slug },
      {
        onSuccess: () => {
          setName("");
          setSlug("");
        },
      },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Categories</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {(categories.data ?? []).map((c, i) => (
            <Badge
              key={c.id}
              style={{ background: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }}
            >
              {c.name}
            </Badge>
          ))}
          {categories.data?.length === 0 ? (
            <span className="text-sm text-muted-foreground">
              No categories yet.
            </span>
          ) : null}
        </div>

        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field label="Slug">
            <Input value={slug} onChange={(e) => setSlug(e.target.value)} required />
          </Field>
          <div className="flex items-end">
            <Button type="submit" disabled={createCategory.isPending}>
              Add category
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function ParticipantsCard({ eventId }: { eventId: string }) {
  const participants = useEventParticipants(eventId);
  const categories = useCategories(eventId);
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
                    <td className="py-2 pr-4">{registration.status}</td>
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
