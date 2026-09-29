import { useMemo, useState } from "react";
import type { EmptyAccountDto } from "@/core/entities";
import { useEmptyAccounts } from "@/application/accounts";
import { isAdmin, useMe } from "@/application/me";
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
  const accountsQuery = useEmptyAccounts(isAdmin(me.data));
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
      return [fullName, account.name, account.email, account.phone]
        .some((value) => value?.toLowerCase().includes(term));
    });
  }, [accounts, search]);

  return (
    <div>
      <PageHeader
        title="Empty Accounts"
        description="Logto accounts with no registration for any event. Staff accounts are excluded."
      />

      {me.isLoading || accountsQuery.isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : accountsQuery.isError ? (
        <p className="text-sm text-destructive">
          Empty accounts could not be loaded.
        </p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Input
              type="search"
              aria-label="Search empty accounts"
              placeholder="Search name, email, or phone"
              className="max-w-sm"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              {filteredAccounts.length} of {accounts.length} accounts
            </p>
          </div>

          {accounts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No empty accounts found.
            </p>
          ) : filteredAccounts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No accounts match your search.
            </p>
          ) : (
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Registered</TableHead>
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
