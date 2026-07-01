import { useState } from "react";
import { useLogto } from "@logto/react";
import {
  useAdminEvents,
  useCategories,
  useCreateCategory,
  useCreateEvent,
} from "@/application/events";
import { isAdmin, useMe } from "@/application/me";
import { useEventParticipants } from "@/application/registrations";
import {
  CATEGORY_COLORS,
  PARTICIPATION_ROLE_LABELS,
  type EventStatus,
} from "@/core/entities";
import { Field } from "../components/Field";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Select } from "../components/ui/select";

export function AdminPage() {
  const { isAuthenticated, signIn } = useLogto();
  const me = useMe(isAuthenticated);

  if (!isAuthenticated) {
    return (
      <Card className="mx-auto max-w-md">
        <CardHeader>
          <CardTitle>Admin sign in</CardTitle>
          <CardDescription>Sign in with an admin account.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={() => signIn(`${window.location.origin}/callback`)}>
            Sign in
          </Button>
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
  const [eventId, setEventId] = useState("");

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-extrabold tracking-tight">Admin</h1>

      <CreateEventCard />

      <Card>
        <CardHeader>
          <CardTitle>Manage an event</CardTitle>
          <CardDescription>
            Pick an event to add categories and browse participants.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Field label="Event">
            <Select value={eventId} onChange={(e) => setEventId(e.target.value)}>
              <option value="">Select…</option>
              {(events.data ?? []).map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name} ({ev.status})
                </option>
              ))}
            </Select>
          </Field>
        </CardContent>
      </Card>

      {eventId ? (
        <>
          <CategoriesCard eventId={eventId} />
          <ParticipantsCard eventId={eventId} />
        </>
      ) : null}
    </div>
  );
}

function CreateEventCard() {
  const createEvent = useCreateEvent();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [status, setStatus] = useState<EventStatus>("draft");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    createEvent.mutate(
      { name, slug, status },
      {
        onSuccess: () => {
          setName("");
          setSlug("");
          setStatus("draft");
        },
      },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create event</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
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
              <option value="draft">draft</option>
              <option value="open">open</option>
              <option value="closed">closed</option>
            </Select>
          </Field>
          <div className="sm:col-span-3">
            <Button type="submit" disabled={createEvent.isPending}>
              {createEvent.isPending ? "Creating…" : "Create event"}
            </Button>
            {createEvent.isError ? (
              <span className="ml-3 text-sm text-destructive">
                {(createEvent.error as Error).message}
              </span>
            ) : null}
          </div>
        </form>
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
