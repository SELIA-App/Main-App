import { useEffect, useMemo, useState } from "react";
import { Eye, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useRoleAccountSearch, useRoleAccounts } from "@/application/roleAccounts";
import {
  useChangeWorkDeclarationSignedOn,
  useRemoveWorkDeclarationSignature,
  useSignWorkDeclaration,
  useWorkDeclarationSigners,
  useWorkDeclarations,
} from "@/application/workDeclarations";
import {
  teamMemberName,
  type RoleHolder,
  type WorkDeclarationSignatureView,
  type WorkDeclarationSigner,
  type WorkDeclarationStatus,
  type WorkDeclarationView,
} from "@/core/entities";
import { todayInSofia } from "@/lib/scheduleFormat";
import {
  WORK_DECLARATION_STATUS_BADGES,
  WORK_DECLARATION_STATUS_LABELS,
  formatCalendarDate,
  nextExpiryOf,
  validUntilLabel,
} from "@/lib/workDeclarations";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { ViewportTable } from "@/ui/components/admin/ViewportTable";
import { FilterBar } from "@/ui/components/filters/FilterBar";
import { FilterSelect } from "@/ui/components/filters/ListFilters";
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
import { Label } from "@/ui/components/ui/label";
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

/** What the signers are narrowed to; the Declarations tab sets it from a count. */
export interface SignersFilter {
  search?: string;
  declarationId?: string;
  status?: WorkDeclarationStatus;
}

/** A person to sign for: from the list, or found by search. */
interface Person {
  subject: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  username: string | null;
}

const contactOf = (person: { email: string | null; phone: string | null }) =>
  [person.email, person.phone].filter(Boolean).join(" · ");

const STATUS_OPTIONS = (
  Object.entries(WORK_DECLARATION_STATUS_LABELS) as [WorkDeclarationStatus, string][]
).map(([value, label]) => ({ value, label }));

/** A signature's state as a badge; a current one of an archived declaration is „Архивирана“. */
function StatusBadge({
  signature,
  archived,
}: {
  signature: WorkDeclarationSignatureView;
  archived: boolean;
}) {
  if (archived) return <Badge variant="neutral">Архивирана</Badge>;
  return (
    <Badge variant={WORK_DECLARATION_STATUS_BADGES[signature.status]}>
      {WORK_DECLARATION_STATUS_LABELS[signature.status]}
    </Badge>
  );
}

/**
 * „Подписали“: everyone with at least one signature, one row each; opening a
 * person shows every signing of theirs, the history included.
 */
export function WorkDeclarationSignersTab({
  filter,
  onFilterChange,
}: {
  filter: SignersFilter;
  onFilterChange: (filter: SignersFilter) => void;
}) {
  const signers = useWorkDeclarationSigners();
  const declarations = useWorkDeclarations();
  const [opened, setOpened] = useState<string | null>(null);
  /** The sign dialog, for a chosen person or one to find; null when closed. */
  const [signing, setSigning] = useState<{ person: Person | null } | null>(null);

  const declarationsById = useMemo(
    () => new Map((declarations.data ?? []).map((d) => [d.id, d])),
    [declarations.data],
  );
  const all = signers.data ?? [];
  const tokens = (filter.search ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rows = all.filter((signer) => {
    const current = signer.signatures.filter(
      (s) =>
        s.current &&
        (!filter.declarationId || s.declarationId === filter.declarationId) &&
        (!filter.status || s.status === filter.status),
    );
    if ((filter.declarationId || filter.status) && current.length === 0) return false;
    const haystack = [signer.name, signer.username, signer.email, signer.phone]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
  const hasFilters = Boolean(filter.search || filter.declarationId || filter.status);
  const openedSigner = all.find((s) => s.subject === opened) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button onClick={() => setSigning({ person: null })}>
          <Plus className="mr-2 h-4 w-4" /> Отбележи подпис
        </Button>
      </div>

      <FilterBar
        search={{
          value: filter.search ?? "",
          onChange: (search) => onFilterChange({ ...filter, search }),
          placeholder: "Търсене по име, имейл или телефон",
        }}
        onClear={hasFilters ? () => onFilterChange({}) : undefined}
      >
        <FilterSelect
          label="Декларация"
          allLabel="Всички декларации"
          value={filter.declarationId}
          onChange={(declarationId) => onFilterChange({ ...filter, declarationId })}
          options={(declarations.data ?? []).map((d) => ({
            value: d.id,
            label: d.archivedAt ? `${d.name} (архивирана)` : d.name,
          }))}
        />
        <FilterSelect
          label="Състояние"
          allLabel="Всички състояния"
          value={filter.status}
          onChange={(status) =>
            onFilterChange({ ...filter, status: status as WorkDeclarationStatus | undefined })
          }
          options={STATUS_OPTIONS}
        />
      </FilterBar>

      {signers.isLoading || declarations.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : signers.isError ? (
        <p className="text-sm text-destructive" role="alert">
          Подписалите не могат да се заредят.{" "}
          <button type="button" className="underline" onClick={() => void signers.refetch()}>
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
              {all.length === 0
                ? "Още няма отбелязани подписи."
                : "Няма хора по тези филтри."}
            </p>
          ) : (
            <ViewportTable>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Име</TableHead>
                    <TableHead>Декларации</TableHead>
                    <TableHead className="text-right">Активни</TableHead>
                    <TableHead>Най-близко изтичане</TableHead>
                    <TableHead className="text-right">Действия</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((signer) => {
                    const current = signer.signatures
                      .filter((s) => s.current)
                      .sort((a, b) =>
                        (declarationsById.get(a.declarationId)?.name ?? "").localeCompare(
                          declarationsById.get(b.declarationId)?.name ?? "",
                          "bg",
                        ),
                      );
                    return (
                      <TableRow key={signer.subject}>
                        <TableCell>
                          <div className="font-medium">{teamMemberName(signer)}</div>
                          {contactOf(signer) ? (
                            <div className="text-xs text-muted-foreground">
                              {contactOf(signer)}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="max-w-md whitespace-normal">
                          <div className="flex flex-wrap gap-1">
                            {current.map((signature) => {
                              const declaration = declarationsById.get(signature.declarationId);
                              const archived = Boolean(declaration?.archivedAt);
                              return (
                                <Badge
                                  key={signature.id}
                                  variant={
                                    archived
                                      ? "neutral"
                                      : WORK_DECLARATION_STATUS_BADGES[signature.status]
                                  }
                                  title={`${WORK_DECLARATION_STATUS_LABELS[signature.status]}, ${validUntilLabel(signature.validUntil)}`}
                                >
                                  {declaration?.name ?? "—"}
                                </Badge>
                              );
                            })}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          {current.filter((s) => s.active).length}
                        </TableCell>
                        <TableCell className="text-sm">
                          {formatCalendarDate(nextExpiryOf(current))}
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Декларации на ${teamMemberName(signer)}`}
                              title="Детайли"
                              onClick={() => setOpened(signer.subject)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </ViewportTable>
          )}
        </>
      )}

      <SignerSheet
        signer={openedSigner}
        declarationsById={declarationsById}
        onClose={() => setOpened(null)}
        onSign={(person) => setSigning({ person })}
      />
      {signing ? (
        <SignDialog
          person={signing.person}
          declarations={(declarations.data ?? []).filter((d) => !d.archivedAt)}
          signers={all}
          onClose={() => setSigning(null)}
        />
      ) : null}
    </div>
  );
}

/** One person's signatures, grouped by declaration, the history under the current one. */
function SignerSheet({
  signer,
  declarationsById,
  onClose,
  onSign,
}: {
  signer: WorkDeclarationSigner | null;
  declarationsById: Map<string, WorkDeclarationView>;
  onClose: () => void;
  onSign: (person: Person) => void;
}) {
  const remove = useRemoveWorkDeclarationSignature();
  const [editing, setEditing] = useState<WorkDeclarationSignatureView | null>(null);
  const [toRemove, setToRemove] = useState<WorkDeclarationSignatureView | null>(null);

  const groups = useMemo(() => {
    const byDeclaration = new Map<string, WorkDeclarationSignatureView[]>();
    for (const signature of signer?.signatures ?? []) {
      byDeclaration.set(signature.declarationId, [
        ...(byDeclaration.get(signature.declarationId) ?? []),
        signature,
      ]);
    }
    return [...byDeclaration.entries()]
      .map(([declarationId, signatures]) => ({
        declaration: declarationsById.get(declarationId),
        declarationId,
        signatures,
      }))
      .sort(
        (a, b) =>
          Number(Boolean(a.declaration?.archivedAt)) - Number(Boolean(b.declaration?.archivedAt)) ||
          (a.declaration?.name ?? "").localeCompare(b.declaration?.name ?? "", "bg"),
      );
  }, [signer, declarationsById]);

  return (
    <Sheet open={signer !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {signer ? (
          <>
            <SheetHeader>
              <SheetTitle>{teamMemberName(signer)}</SheetTitle>
              <SheetDescription>{contactOf(signer) || "Служебни декларации"}</SheetDescription>
            </SheetHeader>
            <div className="space-y-5 px-4 pb-6">
              <Button size="sm" onClick={() => onSign(signer)}>
                <Plus className="mr-1 h-4 w-4" /> Отбележи подпис
              </Button>
              {groups.map(({ declaration, declarationId, signatures }) => (
                <section key={declarationId} className="space-y-2">
                  <h3 className="flex flex-wrap items-center gap-2 font-medium">
                    {declaration?.name ?? "—"}
                    {declaration?.archivedAt ? (
                      <Badge variant="neutral">архивирана</Badge>
                    ) : null}
                  </h3>
                  <ul className="divide-y rounded-md border">
                    {signatures.map((signature) => (
                      <li
                        key={signature.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-sm">
                            Подписана на {formatCalendarDate(signature.signedOn)}
                            {signature.current ? null : (
                              <span className="text-muted-foreground"> · по-стар подпис</span>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {validUntilLabel(signature.validUntil)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {signature.current ? (
                            <StatusBadge
                              signature={signature}
                              archived={Boolean(declaration?.archivedAt)}
                            />
                          ) : null}
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Промени датата на подписа от ${formatCalendarDate(signature.signedOn)}`}
                            title="Промени датата"
                            onClick={() => setEditing(signature)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Премахни подписа от ${formatCalendarDate(signature.signedOn)}`}
                            title="Премахни"
                            onClick={() => setToRemove(signature)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        ) : null}
      </SheetContent>
      {editing ? (
        <SignedOnDialog signature={editing} onClose={() => setEditing(null)} />
      ) : null}
      <ConfirmDialog
        open={toRemove !== null}
        onOpenChange={(open) => !open && setToRemove(null)}
        title="Премахване на подписа?"
        description={
          toRemove
            ? `Подписът от ${formatCalendarDate(toRemove.signedOn)} ще бъде премахнат. Направете го само ако е отбелязан по грешка.`
            : undefined
        }
        confirmLabel="Премахни"
        loading={remove.isPending}
        onConfirm={() => {
          if (!toRemove) return;
          remove.mutate(toRemove.id, {
            onSuccess: () => {
              toast.success("Подписът е премахнат");
              setToRemove(null);
            },
          });
        }}
      />
    </Sheet>
  );
}

/** Corrects the date of one signature. */
function SignedOnDialog({
  signature,
  onClose,
}: {
  signature: WorkDeclarationSignatureView;
  onClose: () => void;
}) {
  const change = useChangeWorkDeclarationSignedOn();
  const [signedOn, setSignedOn] = useState(signature.signedOn);
  const today = todayInSofia();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await change.mutateAsync({ id: signature.id, signedOn });
    } catch {
      return; // shown by the mutation
    }
    toast.success("Датата е запазена");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Дата на подписване</DialogTitle>
          <DialogDescription>Датата, на която е подписана декларацията.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <Input
            type="date"
            aria-label="Дата на подписване"
            max={today}
            required
            value={signedOn}
            onChange={(e) => setSignedOn(e.target.value)}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={change.isPending}>
              Отказ
            </Button>
            <Button
              type="submit"
              disabled={change.isPending || !signedOn || signedOn > today}
            >
              Запази
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Records that a person signed a declaration; the date starts as today. */
function SignDialog({
  person: initialPerson,
  declarations,
  signers,
  onClose,
}: {
  person: Person | null;
  declarations: WorkDeclarationView[];
  signers: WorkDeclarationSigner[];
  onClose: () => void;
}) {
  const sign = useSignWorkDeclaration();
  const today = todayInSofia();
  const [person, setPerson] = useState<Person | null>(initialPerson);
  const [declarationId, setDeclarationId] = useState<string | undefined>(
    declarations.length === 1 ? declarations[0]!.id : undefined,
  );
  const [signedOn, setSignedOn] = useState(today);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  /** Off: only people with a role, filtered here; on: everyone, searched on the server. */
  const [withoutRoles, setWithoutRoles] = useState(false);
  const withRoles = useRoleAccounts();
  const found = useRoleAccountSearch(person || !withoutRoles ? "" : query);

  // Search once typing pauses, not on every key.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const previous = person
    ? signers
        .find((s) => s.subject === person.subject)
        ?.signatures.find((s) => s.current && s.declarationId === declarationId)
    : undefined;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const declaration = declarations.find((d) => d.id === declarationId);
    if (!person || !declaration) return;
    try {
      await sign.mutateAsync({
        declarationId: declaration.id,
        declarationName: declaration.name,
        subject: person.subject,
        signedOn,
      });
    } catch {
      return; // shown by the mutation
    }
    toast.success("Подписът е отбелязан");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Отбелязване на подпис</DialogTitle>
          <DialogDescription>
            Кой коя декларация е подписал и на коя дата.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sign-person">Човек</Label>
            {person ? (
              <div className="flex items-center justify-between gap-2 rounded-md border px-3 py-2">
                <div className="min-w-0">
                  <div className="font-medium">{teamMemberName(person)}</div>
                  {contactOf(person) ? (
                    <div className="text-xs text-muted-foreground">{contactOf(person)}</div>
                  ) : null}
                </div>
                {initialPerson ? null : (
                  <Button type="button" variant="link" className="h-auto p-0" onClick={() => setPerson(null)}>
                    Смени
                  </Button>
                )}
              </div>
            ) : (
              <>
                <Input
                  id="sign-person"
                  autoFocus
                  value={text}
                  placeholder={
                    withoutRoles
                      ? "Име, имейл или телефон — поне 3 знака"
                      : "Име, имейл или телефон"
                  }
                  onChange={(e) => setText(e.target.value)}
                />
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={withoutRoles}
                    onCheckedChange={(checked) => setWithoutRoles(checked === true)}
                  />
                  Зареди и хора без роли
                </label>
                <PersonResults
                  {...(withoutRoles
                    ? {
                        loading: query.trim().length >= 3 && found.isFetching && !found.data,
                        failed: found.isError,
                        people:
                          query.trim().length < 3 ? null : (found.data ?? []),
                        hint: "Въведете поне 3 знака, за да търсите сред всички профили.",
                        empty: "Няма намерени профили. Профил се създава от „Потребители с роли“.",
                      }
                    : {
                        loading: withRoles.isLoading,
                        failed: withRoles.isError,
                        people: matching(withRoles.data ?? [], text),
                        hint: "",
                        empty: "Няма хора с роли по това търсене.",
                      })}
                  refreshing={withoutRoles && found.isFetching && Boolean(found.data)}
                  onPick={setPerson}
                />
              </>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sign-declaration">Декларация</Label>
            {declarations.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Няма декларации за подписване. Добавете ги в таб „Декларации“.
              </p>
            ) : (
              <Select value={declarationId} onValueChange={setDeclarationId}>
                <SelectTrigger id="sign-declaration" className="w-full">
                  <SelectValue placeholder="Изберете декларация" />
                </SelectTrigger>
                <SelectContent>
                  {declarations.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sign-date">Дата на подписване</Label>
            <Input
              id="sign-date"
              type="date"
              max={today}
              required
              value={signedOn}
              onChange={(e) => setSignedOn(e.target.value)}
            />
          </div>
          {previous ? (
            <p className="text-sm text-muted-foreground">
              Вече има подпис от {formatCalendarDate(previous.signedOn)}. Той
              остава в историята. Важи подписът с най-късна дата.
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={sign.isPending}>
              Отказ
            </Button>
            <Button
              type="submit"
              disabled={
                sign.isPending || !person || !declarationId || !signedOn || signedOn > today
              }
            >
              Отбележи
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Accounts whose name, username, e-mail or phone holds every typed word. */
function matching(accounts: RoleHolder[], text: string): RoleHolder[] {
  const tokens = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return accounts.filter((account) => {
    const haystack = [account.name, account.username, account.email, account.phone]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

/**
 * The people to pick from, in a box of fixed height so the dialog keeps its
 * size while results load or change.
 */
function PersonResults({
  loading,
  refreshing,
  failed,
  people,
  hint,
  empty,
  onPick,
}: {
  loading: boolean;
  refreshing: boolean;
  failed: boolean;
  /** null: nothing searched yet, show the hint. */
  people: RoleHolder[] | null;
  hint: string;
  empty: string;
  onPick: (person: Person) => void;
}) {
  const message = (text: string, alert = false) => (
    <p
      className={`flex h-full items-center justify-center px-4 text-center text-sm ${alert ? "text-destructive" : "text-muted-foreground"}`}
      role={alert ? "alert" : undefined}
    >
      {text}
    </p>
  );

  return (
    <div className="relative h-60 overflow-y-auto rounded-md border" aria-busy={loading || refreshing}>
      {loading ? (
        <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Зареждане…
        </div>
      ) : failed ? (
        message("Хората не могат да се заредят. Опитайте отново.", true)
      ) : people === null ? (
        message(hint)
      ) : people.length === 0 ? (
        message(empty)
      ) : (
        <ul className="space-y-1 p-1">
          {people.map((account) => (
            <li key={account.subject}>
              <button
                type="button"
                className="flex min-h-11 w-full flex-col items-start rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                onClick={() => onPick(account)}
              >
                <span className="font-medium">{teamMemberName(account)}</span>
                <span className="text-xs text-muted-foreground">
                  {contactOf(account) || "—"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {refreshing ? (
        <Loader2 className="absolute top-2 right-2 h-4 w-4 animate-spin text-muted-foreground" />
      ) : null}
    </div>
  );
}
