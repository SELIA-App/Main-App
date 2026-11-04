import { useEffect, useState } from "react";
import { Eye, Plus } from "lucide-react";
import { toast } from "sonner";
import { useMe } from "@/application/me";
import {
  useAllRoles,
  useChangeAccountRoles,
  useCreateRoleAccount,
  useRoleAccountSearch,
  useRoleAccounts,
} from "@/application/roleAccounts";
import { teamMemberName, type RoleHolder } from "@/core/entities";
import { accountDraftFrom } from "@/lib/newAccount";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { FilterBar } from "@/ui/components/filters/FilterBar";
import { FilterSelect } from "@/ui/components/filters/ListFilters";
import { NewAccountDialog } from "@/ui/components/NewAccountDialog";
import { RoleBadge } from "@/ui/components/roles/RoleBadge";
import { RolesSheet, type RolesSheetPerson } from "@/ui/components/roles/RolesSheet";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Input } from "@/ui/components/ui/input";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/ui/components/ui/table";

const contactOf = (person: { email: string | null; phone: string | null }) =>
  [person.email, person.phone].filter(Boolean).join(" · ");

const asPerson = (account: RoleHolder): RolesSheetPerson => ({
  subject: account.subject,
  name: teamMemberName(account),
  roles: account.roles,
});

/**
 * „Потребители с роли“ (`system:admin`, ADR 0010): everyone holding a role of
 * ours, and where any of our roles is given and taken. Someone without a role
 * is found with „Добави“, or gets a new account there.
 */
export function RoleAccountsPage() {
  const me = useMe();
  const accounts = useRoleAccounts();
  const roles = useAllRoles();
  const change = useChangeAccountRoles();
  const createAccount = useCreateRoleAccount();
  const [search, setSearch] = useState("");
  const [roleId, setRoleId] = useState<string | undefined>();
  const [editing, setEditing] = useState<RolesSheetPerson | null>(null);
  const [adding, setAdding] = useState(false);
  /** The new account's form, started from what the search was; null when closed. */
  const [creating, setCreating] = useState<string | null>(null);
  /** The account just made, whose roles open once its password is handed over. */
  const [created, setCreated] = useState<RolesSheetPerson | null>(null);

  const all = accounts.data ?? [];
  const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rows = all.filter((account) => {
    if (roleId && !account.roles.some((r) => r.id === roleId)) return false;
    const haystack = [
      account.name,
      account.username,
      account.email,
      account.phone,
      account.subject,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
  const hasFilters = Boolean(search || roleId);
  // Someone who has no role is not on the list: open them with none.
  const open = (subject: string, fallback: RolesSheetPerson) => {
    const listed = all.find((a) => a.subject === subject);
    setEditing(listed ? asPerson(listed) : fallback);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Платформа"
        title="Потребители с роли"
        description="Всички с роля в бекофиса. Ролите важат за всички събития."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus className="mr-2 h-4 w-4" /> Добави
          </Button>
        }
      />

      <FilterBar
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Търсене по име, имейл, телефон или Logto ID",
        }}
        onClear={
          hasFilters
            ? () => {
                setSearch("");
                setRoleId(undefined);
              }
            : undefined
        }
      >
        <FilterSelect
          label="Роля"
          allLabel="Всички роли"
          value={roleId}
          onChange={setRoleId}
          options={(roles.data ?? []).map((r) => ({ value: r.id, label: r.name }))}
        />
      </FilterBar>

      {accounts.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : accounts.isError ? (
        <p className="text-sm text-destructive" role="alert">
          Потребителите не могат да се заредят.{" "}
          <button type="button" className="underline" onClick={() => void accounts.refetch()}>
            Опитай отново
          </button>
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Показани {rows.length} от {all.length}
          </p>
          {rows.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Няма потребители по тези филтри.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Име</TableHead>
                    <TableHead>Имейл</TableHead>
                    <TableHead>Роли</TableHead>
                    <TableHead className="text-right">Действия</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((account) => (
                    <TableRow key={account.subject}>
                      <TableCell>
                        <div className="font-medium">{teamMemberName(account)}</div>
                        {account.phone ? (
                          <a
                            href={`tel:${account.phone}`}
                            className="text-xs text-muted-foreground hover:underline"
                          >
                            {account.phone}
                          </a>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {account.email ?? "—"}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {account.roles.map((role) => (
                            <RoleBadge key={role.id} role={role} />
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Детайли за ${teamMemberName(account)}`}
                            title="Детайли"
                            onClick={() => setEditing(asPerson(account))}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}

      {adding ? (
        <FindAccountDialog
          onClose={() => setAdding(false)}
          onPick={(account) => {
            setAdding(false);
            setEditing(asPerson(account));
          }}
          onCreateAccount={(text) => {
            setAdding(false);
            setCreating(text);
          }}
        />
      ) : null}
      <NewAccountDialog
        open={creating !== null}
        onOpenChange={(isOpen) => {
          if (isOpen) return;
          setCreating(null);
          // Once the password is handed over, give the new account its roles.
          if (created) {
            setEditing(created);
            setCreated(null);
          }
        }}
        title="Нов профил"
        description="За човек, който още няма профил. След създаването изберете ролите му."
        initial={accountDraftFrom(creating ?? "")}
        create={async (input) => {
          const credentials = await createAccount.mutateAsync(input);
          setCreated({
            subject: credentials.subject,
            name: credentials.name ?? credentials.email ?? credentials.subject,
            roles: [],
          });
          return credentials;
        }}
        existingAction={(account) => ({
          label: "Избери него",
          run: () => {
            setCreating(null);
            open(account.subject, {
              subject: account.subject,
              name: teamMemberName({ ...account, username: null }),
              roles: [],
            });
          },
        })}
      />
      <RolesSheet
        person={editing}
        roles={roles}
        showSubject
        own={editing?.subject === me.data?.subject}
        saving={change.isPending}
        onSave={(roleChange) =>
          editing &&
          change.mutate(
            { subject: editing.subject, change: roleChange },
            {
              onSuccess: () => {
                toast.success("Ролите са запазени");
                setEditing(null);
              },
            },
          )
        }
        onClose={() => setEditing(null)}
      />
    </div>
  );
}

/** Search any account by name, e-mail or phone, to give them roles. */
function FindAccountDialog({
  onClose,
  onPick,
  onCreateAccount,
}: {
  onClose: () => void;
  onPick: (account: RoleHolder) => void;
  /** Someone with no account: make one, starting from the search. */
  onCreateAccount: (search: string) => void;
}) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const found = useRoleAccountSearch(query);

  // Search once typing pauses, not on every key.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text), 300);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Добавяне на роля</DialogTitle>
          <DialogDescription>
            Търсете по име, имейл или телефон и изберете човека.
          </DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          value={text}
          placeholder="Поне 3 знака"
          aria-label="Търсене на профил"
          onChange={(e) => setText(e.target.value)}
        />
        {query.trim().length < 3 ? null : found.isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : (found.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Няма намерени профили.</p>
        ) : (
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {(found.data ?? []).map((account) => (
              <li key={account.subject}>
                <button
                  type="button"
                  className="flex min-h-11 w-full flex-col items-start rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                  onClick={() => onPick(account)}
                >
                  <span className="font-medium">{teamMemberName(account)}</span>
                  <span className="text-xs text-muted-foreground">
                    {[contactOf(account), account.roles.map((r) => r.name).join(", ")]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-muted-foreground">
          Няма го?{" "}
          <Button variant="link" className="h-auto p-0" onClick={() => onCreateAccount(text)}>
            Създай профил
          </Button>
        </p>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Отказ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
