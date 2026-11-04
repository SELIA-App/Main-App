import { useEffect, useMemo, useState } from "react";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAdminEvents } from "@/application/events";
import {
  useAddTeamMembers,
  useCreateTeamAccount,
  useEventTeam,
  useRemoveTeamMember,
  useSetTeamMemberRoles,
  useTeamCandidates,
  useTeamRoles,
} from "@/application/team";
import { teamMemberName, type TeamMember } from "@/core/entities";
import { accountDraftFrom } from "@/lib/newAccount";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { NewAccountDialog } from "@/ui/components/NewAccountDialog";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/ui/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/components/ui/tooltip";
import { PageTitle } from "@/ui/components/ui/typography";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

const contactOf = (person: { email: string | null; phone: string | null }) =>
  [person.email, person.phone].filter(Boolean).join(" · ");

/** What a member does in the event: Owner of entries, escort of a coach. */
function assignmentsOf(member: TeamMember): string {
  const parts: string[] = [];
  if (member.ownerOf > 0) {
    parts.push(
      `отговорник в ${member.ownerOf} ${member.ownerOf === 1 ? "запис" : "записа"}`,
    );
  }
  if (member.escortOf) parts.push(`придружител в „${member.escortOf}“`);
  return parts.join(", ") || "—";
}

/**
 * `Екип` (`events:admin`): the people who work on the event, added by hand
 * (ADR 0009). Each shows the roles they hold, so missing access is visible;
 * the team itself grants nothing. Owners and escorts are chosen from it.
 */
export function EventTeamPage() {
  const { eventId } = useScopedEvent();
  const team = useEventTeam(eventId || undefined);
  const remove = useRemoveTeamMember(eventId);
  const [adding, setAdding] = useState(false);
  /** The new account's form, started from what the search was; null when closed. */
  const [creating, setCreating] = useState<string | null>(null);
  const createAccount = useCreateTeamAccount(eventId);
  const addMembers = useAddTeamMembers(eventId);
  const [copying, setCopying] = useState(false);
  const [toRemove, setToRemove] = useState<TeamMember | null>(null);
  const [editing, setEditing] = useState<TeamMember | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>Екип</PageTitle>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!eventId}
            onClick={() => setCopying(true)}
          >
            <Copy className="mr-1 h-4 w-4" /> Копирай от друго събитие
          </Button>
          <Button size="sm" disabled={!eventId} onClick={() => setAdding(true)}>
            <Plus className="mr-1 h-4 w-4" /> Добави
          </Button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Хората, които работят по събитието. Отговорниците в програмата и
        придружителите в автобусите се избират оттук. Включването в екипа не
        дава достъп: какво вижда всеки зависи от ролите му.
      </p>

      {team.isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : team.isError ? (
        <p className="text-sm text-destructive" role="alert">
          Екипът не може да се зареди.{" "}
          <button type="button" className="underline" onClick={() => void team.refetch()}>
            Опитай отново
          </button>
        </p>
      ) : (team.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">
          В екипа още няма никого. Добавете хората или ги копирайте от друго
          събитие.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Име</TableHead>
                <TableHead>Роли</TableHead>
                <TableHead>В събитието</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {(team.data ?? []).map((member) => (
                <TableRow key={member.subject}>
                  <TableCell>
                    <div className="font-medium">{teamMemberName(member)}</div>
                    {contactOf(member) ? (
                      <div className="text-xs text-muted-foreground">
                        {contactOf(member)}
                      </div>
                    ) : null}
                    {member.registered ? (
                      <div className="text-xs text-warning">
                        има регистрация за събитието
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {member.roles.length === 0 ? (
                        <Badge variant="warning">
                          Без роля
                        </Badge>
                      ) : (
                        member.roles.map((role) => (
                          <Tooltip key={role.name}>
                            <TooltipTrigger asChild>
                              <Badge variant="secondary" tabIndex={0}>
                                {role.name}
                              </Badge>
                            </TooltipTrigger>
                            <TooltipContent>{role.permissions.join(", ")}</TooltipContent>
                          </Tooltip>
                        ))
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">{assignmentsOf(member)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Роли на ${teamMemberName(member)}`}
                        title="Роли"
                        onClick={() => setEditing(member)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Махни ${teamMemberName(member)} от екипа`}
                        onClick={() => setToRemove(member)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {adding ? (
        <AddMembersDialog
          eventId={eventId}
          onClose={() => setAdding(false)}
          onCreateAccount={(search) => {
            setAdding(false);
            setCreating(search);
          }}
        />
      ) : null}
      <NewAccountDialog
        open={creating !== null}
        onOpenChange={(open) => !open && setCreating(null)}
        title="Нов профил в екипа"
        description="За човек, който още няма профил. Добавя се в екипа без роля; роля се дава отделно, ако е нужна."
        initial={accountDraftFrom(creating ?? "")}
        create={(input) => createAccount.mutateAsync(input)}
        existingAction={(account) =>
          team.data?.some((m) => m.subject === account.subject)
            ? null
            : {
                label: "Добави него",
                run: () =>
                  addMembers.mutate([account.subject], {
                    onSuccess: () => {
                      toast.success("Добавен в екипа");
                      setCreating(null);
                    },
                  }),
              }
        }
      />
      <MemberRolesSheet
        eventId={eventId}
        member={editing}
        onClose={() => setEditing(null)}
      />
      {copying ? (
        <CopyTeamDialog
          eventId={eventId}
          team={team.data ?? []}
          onClose={() => setCopying(false)}
        />
      ) : null}
      <ConfirmDialog
        open={toRemove != null}
        onOpenChange={(open) => !open && setToRemove(null)}
        title={`Махане на ${toRemove ? teamMemberName(toRemove) : ""} от екипа?`}
        description="Ролите на човека не се променят. Ако е отговорник в програмата или придружител в автобус, първо го махнете оттам."
        confirmLabel="Махни"
        loading={remove.isPending}
        onConfirm={() => {
          if (!toRemove) return;
          remove.mutate(toRemove.subject, {
            onSuccess: () => {
              toast.success("Махнат от екипа");
              setToRemove(null);
            },
            onSettled: () => setToRemove(null),
          });
        }}
      />
    </div>
  );
}

/** Search accounts by name, e-mail or phone and add the chosen ones. */
function AddMembersDialog({
  eventId,
  onClose,
  onCreateAccount,
}: {
  eventId: string;
  onClose: () => void;
  /** Someone with no account: make one, starting from the search. */
  onCreateAccount: (search: string) => void;
}) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<Map<string, string>>(() => new Map());
  const candidates = useTeamCandidates(eventId, query);
  const add = useAddTeamMembers(eventId);

  // Search once typing pauses, not on every key.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const toggle = (subject: string, name: string, checked: boolean) =>
    setChosen((prev) => {
      const next = new Map(prev);
      if (checked) next.set(subject, name);
      else next.delete(subject);
      return next;
    });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Добавяне в екипа</DialogTitle>
          <DialogDescription>
            Търсете по име, имейл или телефон. Хората с регистрация за това
            събитие не се показват.
          </DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          value={text}
          placeholder="Поне 3 знака"
          aria-label="Търсене на акаунт"
          onChange={(e) => setText(e.target.value)}
        />
        {query.trim().length < 3 ? null : candidates.isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : (candidates.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Няма намерени акаунти.</p>
        ) : (
          <ul className="max-h-72 space-y-2 overflow-y-auto">
            {(candidates.data ?? []).map((candidate) => (
              <li key={candidate.subject}>
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox
                    className="mt-0.5"
                    checked={candidate.inTeam || chosen.has(candidate.subject)}
                    disabled={candidate.inTeam}
                    onCheckedChange={(checked) =>
                      toggle(candidate.subject, teamMemberName(candidate), checked === true)
                    }
                  />
                  <span className="min-w-0">
                    <span className="block font-medium">{teamMemberName(candidate)}</span>
                    <span className="block text-xs text-muted-foreground">
                      {candidate.inTeam ? "вече е в екипа" : contactOf(candidate)}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {chosen.size > 0 ? (
          <p className="text-sm text-muted-foreground">
            Избрани: {[...chosen.values()].join(", ")}
          </p>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Няма го?{" "}
          <Button
            variant="link"
            className="h-auto p-0"
            onClick={() => onCreateAccount(text)}
          >
            Създай профил
          </Button>
        </p>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Отказ
          </Button>
          <Button
            disabled={chosen.size === 0 || add.isPending}
            onClick={() =>
              add.mutate([...chosen.keys()], {
                onSuccess: () => {
                  toast.success(`Добавени в екипа: ${chosen.size}`);
                  onClose();
                },
              })
            }
          >
            Добави
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Copy chosen members of another event's team; copying only adds. */
function CopyTeamDialog({
  eventId,
  team,
  onClose,
}: {
  eventId: string;
  team: TeamMember[];
  onClose: () => void;
}) {
  const events = useAdminEvents();
  const [sourceId, setSourceId] = useState("");
  const source = useEventTeam(sourceId || undefined);
  const add = useAddTeamMembers(eventId);
  const inTeam = useMemo(() => new Set(team.map((m) => m.subject)), [team]);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  const others = (events.data ?? []).filter((event) => event.id !== eventId);
  const copyable = (source.data ?? []).filter((m) => !inTeam.has(m.subject));

  const pickSource = (id: string) => {
    setSourceId(id);
    setChosen(new Set());
  };
  const toggle = (subject: string, checked: boolean) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (checked) next.add(subject);
      else next.delete(subject);
      return next;
    });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Копиране на екип</DialogTitle>
          <DialogDescription>
            Изберете събитие и хората от екипа му. Копирането само добавя.
          </DialogDescription>
        </DialogHeader>
        <Select value={sourceId} onValueChange={pickSource} disabled={others.length === 0}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Избери събитие" />
          </SelectTrigger>
          <SelectContent>
            {others.map((event) => (
              <SelectItem key={event.id} value={event.id}>
                {event.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {sourceId && source.isLoading ? <Skeleton className="h-24 w-full" /> : null}
        {sourceId && source.data ? (
          (source.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              В екипа на това събитие няма никого.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={copyable.length === 0}
                  onClick={() =>
                    setChosen(
                      chosen.size === copyable.length
                        ? new Set()
                        : new Set(copyable.map((m) => m.subject)),
                    )
                  }
                >
                  {chosen.size === copyable.length && copyable.length > 0
                    ? "Махни избора"
                    : "Избери всички"}
                </Button>
              </div>
              <ul className="max-h-72 space-y-2 overflow-y-auto">
                {(source.data ?? []).map((member) => {
                  const already = inTeam.has(member.subject);
                  return (
                    <li key={member.subject}>
                      <label className="flex items-start gap-2 text-sm">
                        <Checkbox
                          className="mt-0.5"
                          checked={already || chosen.has(member.subject)}
                          disabled={already}
                          onCheckedChange={(checked) =>
                            toggle(member.subject, checked === true)
                          }
                        />
                        <span className="min-w-0">
                          <span className="block font-medium">
                            {teamMemberName(member)}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {already
                              ? "вече е в екипа"
                              : member.roles.map((r) => r.name).join(", ") || "Без роля"}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          )
        ) : null}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Отказ
          </Button>
          <Button
            disabled={chosen.size === 0 || add.isPending}
            onClick={() =>
              add.mutate([...chosen], {
                onSuccess: (members) => {
                  const registered = members.filter(
                    (m) => chosen.has(m.subject) && m.registered,
                  ).length;
                  toast.success(
                    registered > 0
                      ? `Добавени в екипа: ${chosen.size}. С регистрация за събитието: ${registered} (отбелязани в списъка).`
                      : `Добавени в екипа: ${chosen.size}`,
                  );
                  onClose();
                },
              })
            }
          >
            Копирай
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Gives and takes a member's roles of ours. The roles are the account's, so
 * they apply in every event; those the caller may not change are disabled.
 */
function MemberRolesSheet({
  eventId,
  member,
  onClose,
}: {
  eventId: string;
  member: TeamMember | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={member !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {member ? (
          <MemberRolesForm
            key={member.subject}
            eventId={eventId}
            member={member}
            onClose={onClose}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function MemberRolesForm({
  eventId,
  member,
  onClose,
}: {
  eventId: string;
  member: TeamMember;
  onClose: () => void;
}) {
  const roles = useTeamRoles(eventId);
  const save = useSetTeamMemberRoles(eventId);
  const initial = useMemo(() => new Set(member.roles.map((r) => r.id)), [member]);
  const [chosen, setChosen] = useState<Set<string>>(initial);
  // Roles the caller may not change are listed only when the member has them.
  const shown = (roles.data ?? []).filter(
    (role) => role.grantable || initial.has(role.id),
  );
  const changed =
    chosen.size !== initial.size || [...chosen].some((id) => !initial.has(id));
  const escortRole = shown.find(
    (role) =>
      role.permissions.length === 1 && role.permissions[0] === "logistics:boarding",
  );
  const losesEscortRole =
    member.escortOf !== null &&
    escortRole !== undefined &&
    initial.has(escortRole.id) &&
    !chosen.has(escortRole.id);

  const toggle = (id: string, checked: boolean) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <>
      <SheetHeader>
        <SheetTitle>Роли на {teamMemberName(member)}</SheetTitle>
        <SheetDescription>
          Ролите важат за всички събития, не само за това. Промяната започва да
          действа, след като човекът излезе от профила си и влезе отново.
        </SheetDescription>
      </SheetHeader>
      <div className="flex flex-1 flex-col gap-3 px-4">
        {roles.isLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : roles.isError ? (
          <p className="text-sm text-destructive" role="alert">
            Ролите не могат да се заредят.{" "}
            <button type="button" className="underline" onClick={() => void roles.refetch()}>
              Опитай отново
            </button>
          </p>
        ) : (
          <ul className="space-y-1">
            {shown.map((role) => (
              <li key={role.id}>
                <label
                  className={`flex min-h-11 items-start gap-2 rounded-md px-1 py-1.5 text-sm ${role.grantable ? "cursor-pointer" : "opacity-60"}`}
                >
                  <Checkbox
                    className="mt-0.5"
                    checked={chosen.has(role.id)}
                    disabled={!role.grantable || save.isPending}
                    onCheckedChange={(checked) => toggle(role.id, checked === true)}
                  />
                  <span className="min-w-0">
                    <span className="block font-medium">{role.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {role.grantable
                        ? role.permissions.join(", ")
                        : "Нямате право да променяте тази роля"}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {losesEscortRole ? (
          <p className="text-sm text-warning">
            Придружител е в „{member.escortOf}“. Без тази роля няма да може да
            отбелязва качването в автобуса.
          </p>
        ) : null}
      </div>
      <SheetFooter className="flex-row justify-end gap-2 border-t bg-background">
        <Button variant="secondary" onClick={onClose}>
          Отказ
        </Button>
        <Button
          disabled={!changed || save.isPending || !roles.data}
          onClick={() =>
            save.mutate(
              { subject: member.subject, roleIds: [...chosen] },
              {
                onSuccess: () => {
                  toast.success("Ролите са запазени");
                  onClose();
                },
              },
            )
          }
        >
          Запази
        </Button>
      </SheetFooter>
    </>
  );
}
