import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { X } from "lucide-react";
import { toast } from "sonner";
import { useSubcategoryNames } from "@/application/events";
import { useMe, canManageTurnIn } from "@/application/me";
import { useAccessibleCategories } from "@/application/scoring";
import { formatSofiaDateTime, formatSofiaRelativeDateTime } from "@/lib/datetime";
import { useSetTurnedIn, useTurnInParticipants } from "@/application/turnIns";
import type { TurnInParticipantDto } from "@/core/entities";
import { OpsTable } from "@/ui/components/accommodation/OpsTable";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { FilterBar } from "@/ui/components/filters/FilterBar";
import { FilterChip, FilterSelect } from "@/ui/components/filters/ListFilters";
import { Button } from "@/ui/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

interface Row {
  p: TurnInParticipantDto;
  category: string;
  subcategory: string;
}

interface Filters {
  search?: string;
  /** `null` once "all categories" is chosen over the single-category default. */
  categoryId?: string | null;
  subcategoryId?: string;
  /** `yes` | `no` | `unarrived` (turned in, but no arrival recorded) */
  turnedIn?: string;
}

export function TurnInPage() {
  const me = useMe();
  const allowed = canManageTurnIn(me.data);
  const { eventId, isLoading: eventLoading } = useScopedEvent();
  const participants = useTurnInParticipants(eventId || undefined, allowed);
  const categories = useAccessibleCategories(eventId || undefined);
  const update = useSetTurnedIn(eventId);
  const [filters, setFilters] = useState<Filters>({});
  const set = (patch: Filters) => setFilters((f) => ({ ...f, ...patch }));

  const categoryOptions = categories.data ?? [];
  // Whoever works in a single category starts filtered to it.
  const categoryId =
    filters.categoryId === undefined
      ? categoryOptions.length === 1
        ? categoryOptions[0]!.id
        : undefined
      : (filters.categoryId ?? undefined);
  const categoryName = new Map(categoryOptions.map((c) => [c.id, c.name]));
  const subcategoryNames = useSubcategoryNames(categoryOptions.map((c) => c.id));
  // Within a category its grade groups; across categories each is prefixed
  // with its category, since the group names repeat.
  const subcategoryOptions = subcategoryNames.list
    .filter((s) => !categoryId || s.categoryId === categoryId)
    .map((s) => ({
      value: s.id,
      label: categoryId
        ? s.name
        : `${categoryName.get(s.categoryId) ?? ""} · ${s.name}`,
    }));

  // Only those competing in a category turn in work.
  const all: Row[] = (participants.data ?? [])
    .filter((p) => p.categoryId)
    .map((p) => ({
      p,
      category: p.categoryId ? (categoryName.get(p.categoryId) ?? "") : "",
      subcategory: p.subcategoryId
        ? (subcategoryNames.names.get(p.subcategoryId) ?? "")
        : "",
    }))
    .sort((a, b) =>
      a.p.code.localeCompare(b.p.code, "bg", { numeric: true }),
    );
  const inCategory = all.filter(
    (r) =>
      (!categoryId || r.p.categoryId === categoryId) &&
      (!filters.subcategoryId || r.p.subcategoryId === filters.subcategoryId),
  );
  const turnedInCount = inCategory.filter((r) => r.p.turnedInAt !== null).length;
  const unarrivedCount = inCategory.filter(
    (r) => r.p.turnedInAt !== null && !r.p.attended,
  ).length;
  const tokens = (filters.search ?? "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const rows = inCategory.filter((r) => {
    if (filters.turnedIn === "unarrived") {
      if (r.p.turnedInAt === null || r.p.attended) return false;
    } else if (
      filters.turnedIn &&
      (r.p.turnedInAt !== null) !== (filters.turnedIn === "yes")
    ) {
      return false;
    }
    // Every token must appear, so "иван 12" narrows.
    const haystack = [r.p.code, r.p.fullName, r.category, r.subcategory]
      .join(" ")
      .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
  const hasFilters = Object.values(filters).some((v) => v !== undefined && v !== "");

  function toggle(r: Row, turnedIn: boolean) {
    update.mutate(
      { registrationId: r.p.registrationId, turnedIn },
      {
        onSuccess: () => {
          toast.success(
            turnedIn
              ? "Работата е отбелязана като предадена"
              : "Отбелязването е премахнато",
          );
          if (turnedIn && !r.p.attended) {
            toast.warning(
              `${r.p.fullName || r.p.code} не е отбелязан като пристигнал в Регистратурата. Проверете там дали е дошъл той или някой на негово място.`,
            );
          }
        },
        onError: (error) =>
          toast.error(
            error instanceof Error ? error.message : "Промяната не бе запазена",
          ),
      },
    );
  }

  const columns: ColumnDef<Row>[] = [
    {
      id: "code",
      header: "КОД",
      size: 96,
      accessorFn: (r) => r.p.code,
      sortingFn: (a, b) =>
        a.original.p.code.localeCompare(b.original.p.code, "bg", {
          numeric: true,
        }),
      cell: ({ row }) => (
        <span className="font-mono font-medium tabular-nums">
          {row.original.p.code}
        </span>
      ),
    },
    {
      id: "name",
      header: "ИМЕ",
      accessorFn: (r) => r.p.fullName,
      cell: ({ row }) =>
        row.original.p.fullName ? (
          <span className="font-medium">{row.original.p.fullName}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      id: "category",
      header: "КАТЕГОРИЯ",
      accessorFn: (r) => r.category,
      cell: ({ row }) => (
        <div className="leading-tight">
          <div>{row.original.category || "—"}</div>
          <div className="text-xs text-muted-foreground">
            {row.original.subcategory}
          </div>
        </div>
      ),
    },
    {
      id: "attended",
      header: "ПРИСТИГНАЛ",
      size: 140,
      accessorFn: (r) => r.p.attended,
      cell: ({ row }) =>
        row.original.p.attended ? (
          <span className="text-sm text-muted-foreground">Пристигнал</span>
        ) : (
          <span
            className={
              row.original.p.turnedInAt !== null
                ? "text-sm font-medium text-[var(--warning)]"
                : "text-sm text-muted-foreground"
            }
          >
            Не е пристигнал
          </span>
        ),
    },
    {
      id: "turnedIn",
      header: "ПРЕДАДЕНА РАБОТА",
      size: 180,
      accessorFn: (r) => r.p.turnedInAt !== null,
      cell: ({ row }) => {
        const { turnedInAt } = row.original.p;
        const checked = turnedInAt !== null;
        return (
          <div className="flex items-center gap-2">
            <Checkbox
              className="size-5"
              checked={checked}
              disabled={update.isPending}
              aria-label={`${checked ? "Отбележи като непредадена" : "Отбележи като предадена"}: ${row.original.p.fullName || row.original.p.code}`}
              onCheckedChange={(value) => {
                if (value === "indeterminate") return;
                toggle(row.original, value);
              }}
            />
            <div className="text-sm leading-tight text-muted-foreground">
              <div>{checked ? "Предадена" : "Не е предадена"}</div>
              {turnedInAt ? (
                <div
                  className="text-xs tabular-nums"
                  title={formatSofiaDateTime(turnedInAt)}
                >
                  {formatSofiaRelativeDateTime(turnedInAt)}
                </div>
              ) : null}
            </div>
          </div>
        );
      },
    },
  ];

  if (!me.isLoading && !allowed) {
    return (
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Нямате достъп</CardTitle>
          <CardDescription>
            Управлението на предадените работи изисква право scoring:turn-in, scoring:coordinator или scoring:admin.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Оценяване"
        title="Предадени работи"
        description="Отбележете кои участници са предали работата си. Само предадени работи се допускат до оценяване."
        actions={
          <span className="rounded-full bg-[color-mix(in_oklab,var(--success)_16%,transparent)] px-3 py-1 text-sm font-bold text-[var(--success)]">
            {turnedInCount} / {inCategory.length} предадени
          </span>
        }
      />

      <FilterBar
        search={{
          value: filters.search ?? "",
          onChange: (search) => set({ search }),
          placeholder: "Търсене по код, име, категория…",
        }}
      >
        <FilterSelect
          label="Категория"
          allLabel="Всички категории"
          value={categoryId}
          onChange={(id) => set({ categoryId: id ?? null, subcategoryId: undefined })}
          options={categoryOptions.map((c) => ({ value: c.id, label: c.name }))}
        />
        <FilterSelect
          label="Подкатегория"
          allLabel="Всички подкатегории"
          value={filters.subcategoryId}
          onChange={(subcategoryId) => set({ subcategoryId })}
          options={subcategoryOptions}
        />
      </FilterBar>

      {me.isLoading || eventLoading || participants.isLoading || categories.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : participants.isError ? (
        <p className="py-12 text-center text-sm text-destructive">
          Неуспешно зареждане на участниците.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <FilterChip
              active={!filters.turnedIn}
              count={inCategory.length}
              onClick={() => set({ turnedIn: undefined })}
            >
              Всички
            </FilterChip>
            <FilterChip
              active={filters.turnedIn === "no"}
              count={inCategory.length - turnedInCount}
              onClick={() =>
                set({ turnedIn: filters.turnedIn === "no" ? undefined : "no" })
              }
            >
              Непредадени
            </FilterChip>
            <FilterChip
              active={filters.turnedIn === "yes"}
              count={turnedInCount}
              onClick={() =>
                set({ turnedIn: filters.turnedIn === "yes" ? undefined : "yes" })
              }
            >
              Предадени
            </FilterChip>
            <FilterChip
              active={filters.turnedIn === "unarrived"}
              count={unarrivedCount}
              onClick={() =>
                set({
                  turnedIn:
                    filters.turnedIn === "unarrived" ? undefined : "unarrived",
                })
              }
            >
              Предали, без пристигане
            </FilterChip>
            <span className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
              Показани {rows.length} от {all.length}
              {hasFilters ? (
                <Button variant="ghost" size="sm" onClick={() => setFilters({})}>
                  <X /> Изчисти
                </Button>
              ) : null}
            </span>
          </div>
          <OpsTable
            columns={columns}
            rows={rows}
            rowKey={(r) => r.p.registrationId}
            rowTint={(r) => (r.p.turnedInAt !== null ? "bg-success/10" : "")}
            primaryColumnId="name"
            emptyLabel="Няма участници по тези филтри."
          />
        </>
      )}
    </div>
  );
}
