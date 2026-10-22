import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useCategories } from "@/application/events";
import { useParticipantRows } from "@/application/registrations";
import {
  useAssignParticipantGroup,
  useCreateParticipantGroup,
  useDeleteParticipantGroup,
  useParticipantGroups,
} from "@/application/scoringAdmin";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Button } from "@/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

const errMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Възникна неочаквана грешка";
const NO_GROUP = "__none__";

/**
 * Participant groups (teams) of one category: create and delete them and put
 * participants in them. Membership comes with the groups list, because the
 * participant list shows it only to `events:admin`.
 */
export function GroupsPage() {
  const { eventId } = useScopedEvent();
  const categories = useCategories(eventId || undefined);
  const [categoryId, setCategoryId] = useState("");
  const [name, setName] = useState("");

  const groups = useParticipantGroups(eventId || undefined, categoryId || undefined);
  const participants = useParticipantRows(eventId || undefined);
  const create = useCreateParticipantGroup(eventId, categoryId);
  const remove = useDeleteParticipantGroup(eventId, categoryId);
  const assign = useAssignParticipantGroup(eventId, categoryId);

  const groupOf = new Map(
    (groups.data ?? []).flatMap((g) =>
      g.registrationIds.map((id) => [id, g.id] as const),
    ),
  );
  const members = (participants.data?.participants ?? [])
    .filter((p) => p.basics.categoryId === categoryId)
    .sort((a, b) =>
      a.basics.code.localeCompare(b.basics.code, "bg", { numeric: true }),
    );

  const onCreate = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    create.mutate(trimmed, {
      onSuccess: () => setName(""),
      onError: (error) => toast.error(errMessage(error)),
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Оценяване"
        title="Групи участници"
        description="Отбори по категории: създайте групи и разпределете участниците в тях."
      />

      <Select
        value={categoryId || undefined}
        onValueChange={setCategoryId}
        disabled={categories.isLoading}
      >
        <SelectTrigger className="w-full max-w-xs">
          <SelectValue placeholder="Изберете категория" />
        </SelectTrigger>
        <SelectContent>
          {(categories.data ?? []).map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {c.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {!categoryId ? null : groups.isLoading || participants.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Групи</CardTitle>
              <CardDescription>
                Група с участници не може да бъде изтрита.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={onCreate} className="flex max-w-md gap-2">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Име на нова група"
                  aria-label="Име на нова група"
                />
                <Button type="submit" disabled={!name.trim() || create.isPending}>
                  Добави
                </Button>
              </form>
              {(groups.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Все още няма групи в тази категория.
                </p>
              ) : (
                <ul className="divide-y rounded-md border">
                  {(groups.data ?? []).map((g) => (
                    <li
                      key={g.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                    >
                      <span className="font-medium">{g.name}</span>
                      <span className="ml-auto text-muted-foreground">
                        {g.registrationIds.length} участници
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Изтрий група ${g.name}`}
                        disabled={remove.isPending}
                        onClick={() =>
                          remove.mutate(g.id, {
                            onError: (error) => toast.error(errMessage(error)),
                          })
                        }
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Участници</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {members.length === 0 ? (
                <p className="px-6 py-8 text-center text-sm text-muted-foreground">
                  Няма участници в тази категория.
                </p>
              ) : (
                <ul className="divide-y">
                  {members.map((p) => (
                    <li
                      key={p.id}
                      className="flex flex-wrap items-center gap-3 px-6 py-2 text-sm"
                    >
                      <span className="w-16 font-mono tabular-nums">
                        {p.basics.code}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium">
                        {p.basics.name ?? "—"}
                      </span>
                      <Select
                        value={groupOf.get(p.id) ?? NO_GROUP}
                        disabled={assign.isPending}
                        onValueChange={(value) =>
                          assign.mutate(
                            {
                              registrationId: p.id,
                              groupId: value === NO_GROUP ? null : value,
                            },
                            { onError: (error) => toast.error(errMessage(error)) },
                          )
                        }
                      >
                        <SelectTrigger
                          className="w-48"
                          aria-label={`Група на ${p.basics.code}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NO_GROUP}>Без група</SelectItem>
                          {(groups.data ?? []).map((g) => (
                            <SelectItem key={g.id} value={g.id}>
                              {g.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
