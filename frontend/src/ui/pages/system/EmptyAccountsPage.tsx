import { useMemo, useState } from "react";
import type { EmptyAccountDto } from "@/core/entities";
import { useEmptyAccounts } from "@/application/accounts";
import { canAdministerSystem, useMe } from "@/application/me";
import { formatSofiaDateTime } from "@/lib/datetime";
import { PageHeader } from "@/ui/components/admin/PageHeader";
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

const EMPTY_ACCOUNTS: EmptyAccountDto[] = [];

export function EmptyAccountsPage() {
  const me = useMe();
  const accountsQuery = useEmptyAccounts(canAdministerSystem(me.data));
  const [search, setSearch] = useState("");
  const accounts = accountsQuery.data ?? EMPTY_ACCOUNTS;
  const filteredAccounts = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return accounts;

    return accounts.filter((account) => {
      const fullName = [
        account.givenName,
        account.middleName,
        account.familyName,
      ]
        .filter((part) => part?.trim())
        .join(" ");
      return [fullName, account.name, account.email, account.phone, account.id]
        .some((value) => value?.toLowerCase().includes(term));
    });
  }, [accounts, search]);

  return (
    <div>
      <PageHeader
        title="Акаунти без регистрации"
        description="Потребителски акаунти без регистрация за събитие. Служебните акаунти не се показват."
      />

      {me.isLoading || accountsQuery.isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : accountsQuery.isError ? (
        <p className="text-sm text-destructive">
          Акаунтите без регистрации не можаха да бъдат заредени.
        </p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Input
              type="search"
              aria-label="Търсене на акаунти без регистрации"
              placeholder="Търсене по име, имейл, телефон или Logto ID"
              className="max-w-sm"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              {filteredAccounts.length} от {accounts.length} акаунта
            </p>
          </div>

          {accounts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Не са открити акаунти без регистрации.
            </p>
          ) : filteredAccounts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Няма акаунти, отговарящи на търсенето.
            </p>
          ) : (
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Име</TableHead>
                    <TableHead>Имейл</TableHead>
                    <TableHead>Телефон</TableHead>
                    <TableHead>Регистриран на</TableHead>
                    <TableHead>Logto ID</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAccounts.map((account) => {
                    const nameParts = [
                      account.givenName,
                      account.middleName,
                      account.familyName,
                    ]
                      .filter((part) => part?.trim())
                      .join(" ");
                    const name = nameParts || account.name || "—";

                    return (
                      <TableRow key={account.id}>
                        <TableCell>{name}</TableCell>
                        <TableCell>{account.email ?? "—"}</TableCell>
                        <TableCell>{account.phone ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          {formatSofiaDateTime(account.createdAt)}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {account.id}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
