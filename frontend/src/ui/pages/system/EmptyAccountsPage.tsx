import { useMemo, useState } from "react";
import type { EmptyAccountDto } from "@/core/entities";
import { useEmptyAccounts } from "@/application/accounts";
import { canAdministerSystem, useMe } from "@/application/me";
import { formatSofiaDateTime, sofiaDayStart } from "@/lib/datetime";
import { ViewportTable } from "@/ui/components/admin/ViewportTable";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { FilterBar, PeriodFilter } from "@/ui/components/filters/FilterBar";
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
  const [fromDay, setFromDay] = useState("");
  const [toDay, setToDay] = useState("");
  const accounts = accountsQuery.data ?? EMPTY_ACCOUNTS;
  const filteredAccounts = useMemo(() => {
    const term = search.trim().toLowerCase();
    // Sofia calendar days, both ends inclusive
    const from = fromDay ? Date.parse(sofiaDayStart(fromDay)) : -Infinity;
    const to = toDay ? Date.parse(sofiaDayStart(toDay, 1)) : Infinity;

    return accounts.filter((account) => {
      const createdAt = Date.parse(account.createdAt);
      if (createdAt < from || createdAt >= to) return false;
      if (!term) return true;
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
  }, [accounts, search, fromDay, toDay]);
  const hasFilters = Boolean(search || fromDay || toDay);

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
          <FilterBar
            search={{
              value: search,
              onChange: setSearch,
              placeholder: "Търсене по име, имейл, телефон или Logto ID",
            }}
            aside={
              <PeriodFilter
                from={fromDay}
                to={toDay}
                onFromChange={setFromDay}
                onToChange={setToDay}
              />
            }
            onClear={
              hasFilters
                ? () => {
                    setSearch("");
                    setFromDay("");
                    setToDay("");
                  }
                : undefined
            }
          />
          <p className="mb-3 mt-4 text-sm text-muted-foreground">
            {filteredAccounts.length} от {accounts.length} акаунта
          </p>

          {accounts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Не са открити акаунти без регистрации.
            </p>
          ) : filteredAccounts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Няма акаунти, отговарящи на филтрите.
            </p>
          ) : (
            <ViewportTable>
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
            </ViewportTable>
          )}
        </>
      )}
    </div>
  );
}
