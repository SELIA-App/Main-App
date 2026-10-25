import { useState, type ReactNode } from "react";
import { Check, Search, X } from "lucide-react";
import { toast } from "sonner";
import { useQueries } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { useCategories } from "@/application/events";
import { qk } from "@/application/queryKeys";
import {
  useParticipantRows,
  useSetCertificateFlags,
} from "@/application/registrations";
import type { ParticipantRowDto } from "@/core/entities";
import type { CertificateUpdate } from "@/core/ports";
import { gateways } from "@/services/container";
import { OpsTable } from "@/ui/components/accommodation/OpsTable";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { Combobox } from "@/ui/components/ui/combobox";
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
import { cn } from "@/lib/utils";

interface Row {
  p: ParticipantRowDto;
  name: string;
  grade: number | null;
  city: string;
  schoolId: string | null;
  school: string;
  categoryId: string;
  category: string;
  subcategoryId: string | null;
  subcategory: string;
  rank: number | null;
  /** Inside the category's tie-inclusive top-N (laureate). */
  top: boolean;
  /** Came to the competition (arrival recorded at the Registry). */
  attended: boolean;
}

interface Filters {
  search?: string;
  categoryId?: string;
  subcategoryId?: string;
  grade?: string;
  city?: string;
  schoolId?: string;
  /** `top` | `ranked` | `unranked` */
  ranking?: string;
  /** `yes` | `no` */
  attended?: string;
  /** `yes` | `no` */
  written?: string;
  /** `yes` only — the chip narrows to handwritten certificates. */
  handwritten?: string;
}

/** Radix Select can't hold an empty value, so "no filter" gets a sentinel. */
const ALL = "__all__";

function FilterSelect({
  label,
  allLabel,
  value,
  onChange,
  options,
}: {
  label: string;
  allLabel: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <Select
      value={value ?? ALL}
      onValueChange={(v) => onChange(v === ALL ? undefined : v)}
      disabled={options.length === 0}
    >
      <SelectTrigger className="w-full" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Same chip look as the admin participants roster's status filter. */
function FilterChip({
  active,
  count,
  onClick,
  children,
}: {
  active: boolean;
  count: number;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
        active
          ? "border-primary bg-primary/10 text-primary shadow-xs ring-1 ring-primary/30"
          : "border-border/60 bg-card text-muted-foreground hover:border-border hover:bg-accent/50 hover:text-foreground",
      )}
    >
      {children}
      <span
        className={cn(
          "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
          active ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground",
        )}
      >
        {count}
      </span>
    </button>
  );
}

const RANK_BADGE =
  "inline-flex min-w-9 justify-center rounded-md px-2 py-0.5 text-base font-black tabular-nums";

function haystack(r: Row): string {
  return [
    r.p.basics.code,
    r.name,
    r.grade === null ? null : String(r.grade),
    r.city,
    r.school,
    r.category,
    r.subcategory,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function matches(r: Row, f: Filters): boolean {
  const flags = r.p.certificates;
  const yesNo = (v: string | undefined, actual: boolean) =>
    !v || actual === (v === "yes");
  if (f.categoryId && r.categoryId !== f.categoryId) return false;
  if (f.subcategoryId && r.subcategoryId !== f.subcategoryId) return false;
  if (f.grade && String(r.grade) !== f.grade) return false;
  if (f.city && r.city !== f.city) return false;
  if (f.schoolId && r.schoolId !== f.schoolId) return false;
  if (f.ranking === "top" && !r.top) return false;
  if (f.ranking === "ranked" && r.rank === null) return false;
  if (f.ranking === "unranked" && r.rank !== null) return false;
  if (!yesNo(f.attended, r.attended)) return false;
  if (!yesNo(f.written, flags?.certificateWritten ?? false)) return false;
  if (!yesNo(f.handwritten, flags?.handwrittenCertificate ?? false)) return false;
  const t = f.search?.trim().toLowerCase();
  if (!t) return true;
  // Every token must appear, so "иван пловдив" narrows.
  const h = haystack(r);
  return t.split(/\s+/).every((token) => h.includes(token));
}

const byBg = (a: string, b: string) => a.localeCompare(b, "bg");

/** The full name only — never the participant code standing in for it. */
function fullName(basics: ParticipantRowDto["basics"]): string {
  return (
    [basics.givenName, basics.middleName, basics.familyName]
      .filter(Boolean)
      .join(" ") ||
    basics.name ||
    ""
  );
}

/**
 * Worklist for the people writing certificates: every competing student with
 * their school, city and rank, plus the two flags they flip while working
 * (certificate written / must be handwritten). Flags, rank and laureate come
 * from the participant list's Certificates group.
 */
export function CertificatesPage() {
  const { eventId } = useScopedEvent();
  const participants = useParticipantRows(eventId || undefined);
  const categories = useCategories(eventId || undefined);
  const setFlags = useSetCertificateFlags(eventId);
  const [filters, setFilters] = useState<Filters>({});
  const set = (patch: Filters) => setFilters((f) => ({ ...f, ...patch }));

  const subcategoryQueries = useQueries({
    queries: (categories.data ?? []).map((c) => ({
      queryKey: qk.subcategories(c.id),
      queryFn: () => gateways.categories.listSubcategories(c.id),
    })),
  });
  const subcategories = subcategoryQueries.flatMap((q) => q.data ?? []);
  const categoryName = new Map(
    (categories.data ?? []).map((c) => [c.id, c.name]),
  );
  const subcategoryName = new Map(subcategories.map((s) => [s.id, s.name]));
  const all: Row[] = (participants.data?.participants ?? [])
    .filter((p) => p.basics.categoryId)
    .map((p) => {
      const { basics } = p;
      return {
        p,
        name: fullName(basics),
        grade: basics.grade,
        city: basics.settlement ?? basics.school?.settlement ?? "",
        schoolId: basics.school?.id ?? null,
        school: basics.school?.name ?? "",
        categoryId: basics.categoryId!,
        category: categoryName.get(basics.categoryId!) ?? "",
        subcategoryId: basics.subcategoryId,
        subcategory: basics.subcategoryId
          ? (subcategoryName.get(basics.subcategoryId) ?? "")
          : "",
        rank: p.certificates?.rank ?? null,
        top: p.certificates?.laureate ?? false,
        attended: p.certificates?.attended ?? false,
      };
    })
    // Default order for writing: category, then best rank first.
    .sort(
      (a, b) =>
        byBg(a.category, b.category) ||
        (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
        byBg(a.name, b.name),
    );

  const rows = all.filter((r) => matches(r, filters));
  const writtenCount = all.filter(
    (r) => r.p.certificates?.certificateWritten,
  ).length;
  const handwrittenCount = all.filter(
    (r) => r.p.certificates?.handwrittenCertificate,
  ).length;
  const hasFilters = Object.values(filters).some(Boolean);

  // Filter options come from the people actually on the list, not catalogs.
  const cities = [...new Set(all.map((r) => r.city).filter(Boolean))].sort(
    byBg,
  );
  const grades = [
    ...new Set(all.map((r) => r.grade).filter((g) => g !== null)),
  ].sort((a, b) => a - b);
  const schoolOptions = [
    ...new Map(
      all.filter((r) => r.schoolId).map((r) => [r.schoolId!, r.school]),
    ),
  ].sort((a, b) => byBg(a[1], b[1]));
  const subcategoryOptions = filters.categoryId
    ? subcategories.filter((s) => s.categoryId === filters.categoryId)
    : [];

  function toggle(id: string, input: CertificateUpdate) {
    setFlags.mutate(
      { id, input },
      {
        onError: (e) =>
          toast.error(e instanceof Error ? e.message : "Неуспешна промяна"),
      },
    );
  }

  const columns: ColumnDef<Row>[] = [
    {
      id: "code",
      header: "ИД",
      size: 80,
      accessorFn: (r) => r.p.basics.code,
      cell: ({ row }) => (
        <span className="font-mono tabular-nums">
          {row.original.p.basics.code}
        </span>
      ),
    },
    {
      id: "name",
      header: "ИМЕ",
      accessorFn: (r) => r.name,
      cell: ({ row }) =>
        row.original.name ? (
          <span className="font-medium">{row.original.name}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      id: "grade",
      header: "КЛАС",
      size: 72,
      accessorFn: (r) => r.grade ?? -1,
      cell: ({ row }) => row.original.grade ?? "—",
    },
    {
      id: "school",
      header: "УЧИЛИЩЕ / ГРАД",
      accessorFn: (r) => r.school,
      cell: ({ row }) => (
        <div className="leading-tight">
          <div>{row.original.school || "—"}</div>
          <div className="text-xs text-muted-foreground">
            {row.original.city}
          </div>
        </div>
      ),
    },
    {
      id: "category",
      header: "КАТЕГОРИЯ",
      size: 160,
      accessorFn: (r) => r.category,
      cell: ({ row }) => (
        <div className="leading-tight">
          <div>{row.original.category}</div>
          <div className="text-xs text-muted-foreground">
            {row.original.subcategory}
          </div>
        </div>
      ),
    },
    {
      id: "rank",
      header: "КЛАСИРАНЕ",
      size: 124,
      // Unranked sorts last in ascending order.
      accessorFn: (r) => r.rank ?? Number.MAX_SAFE_INTEGER,
      cell: ({ row }) =>
        row.original.rank === null ? (
          <span className="text-muted-foreground">—</span>
        ) : row.original.top ? (
          <span
            className={`${RANK_BADGE} bg-primary text-primary-foreground`}
            title="Отличен"
          >
            {row.original.rank}
          </span>
        ) : (
          <span
            className={`${RANK_BADGE} bg-[color-mix(in_oklab,var(--primary)_14%,transparent)] text-primary`}
          >
            {row.original.rank}
          </span>
        ),
    },
    {
      id: "attended",
      header: "ДОШЪЛ",
      size: 96,
      accessorFn: (r) => r.attended,
      cell: ({ row }) =>
        row.original.attended ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_oklab,var(--success)_16%,transparent)] px-2 py-0.5 text-xs font-semibold text-[var(--success)]">
            <Check className="size-3.5" /> Да
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
            <X className="size-3.5" /> Не
          </span>
        ),
    },
    {
      id: "handwritten",
      header: "РЪКОПИСЕН",
      size: 124,
      accessorFn: (r) => r.p.certificates?.handwrittenCertificate ?? false,
      cell: ({ row }) => {
        const p = row.original.p;
        return (
          <Checkbox
            className="size-5"
            aria-label={`Ръкописен сертификат за ${row.original.name}`}
            checked={p.certificates?.handwrittenCertificate ?? false}
            onCheckedChange={(checked) =>
              toggle(p.id, { handwrittenCertificate: checked === true })
            }
          />
        );
      },
    },
    {
      id: "written",
      header: "НАПИСАН",
      size: 112,
      accessorFn: (r) => r.p.certificates?.certificateWritten ?? false,
      cell: ({ row }) => {
        const p = row.original.p;
        return (
          <Checkbox
            className="size-5"
            aria-label={`Написан сертификат за ${row.original.name}`}
            checked={p.certificates?.certificateWritten ?? false}
            onCheckedChange={(checked) =>
              toggle(p.id, { certificateWritten: checked === true })
            }
          />
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Оценяване"
        title="Сертификати"
        description="Списък за писане на сертификати: класиране, училище и отметка за написан сертификат."
        actions={
          <span className="rounded-full bg-[color-mix(in_oklab,var(--success)_16%,transparent)] px-3 py-1 text-sm font-bold text-[var(--success)]">
            {writtenCount} / {all.length} написани
          </span>
        }
      />

      <div className="space-y-3 rounded-lg border border-border bg-card p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={filters.search ?? ""}
            onChange={(e) => set({ search: e.target.value })}
            placeholder="Търсене по ИД, име, град, училище, категория…"
            aria-label="Търсене"
            className="pl-9"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-6">
          <FilterSelect
            label="Категория"
            allLabel="Всички категории"
            value={filters.categoryId}
            onChange={(categoryId) => set({ categoryId, subcategoryId: undefined })}
            options={(categories.data ?? []).map((c) => ({
              value: c.id,
              label: c.name,
            }))}
          />
          {/* Subcategories only make sense within the chosen category. */}
          {subcategoryOptions.length > 0 ? (
            <FilterSelect
              label="Подкатегория"
              allLabel="Всички подкатегории"
              value={filters.subcategoryId}
              onChange={(subcategoryId) => set({ subcategoryId })}
              options={subcategoryOptions.map((s) => ({
                value: s.id,
                label: s.name,
              }))}
            />
          ) : null}
          <FilterSelect
            label="Клас"
            allLabel="Всички класове"
            value={filters.grade}
            onChange={(grade) => set({ grade })}
            options={grades.map((g) => ({ value: String(g), label: `${g} клас` }))}
          />
          <FilterSelect
            label="Класиране"
            allLabel="Всяко класиране"
            value={filters.ranking}
            onChange={(ranking) => set({ ranking })}
            options={[
              { value: "top", label: "Отличени" },
              { value: "ranked", label: "С класиране" },
              { value: "unranked", label: "Без класиране" },
            ]}
          />
          <FilterSelect
            label="Присъствие"
            allLabel="Дошли и недошли"
            value={filters.attended}
            onChange={(attended) => set({ attended })}
            options={[
              { value: "yes", label: "Дошли" },
              { value: "no", label: "Недошли" },
            ]}
          />
          <Combobox
            className="bg-card"
            value={filters.city ?? ""}
            onChange={(city) => set({ city: city || undefined })}
            placeholder="Всички градове"
            searchPlaceholder="Търсене на град…"
            options={[
              { value: "", label: "Всички градове" },
              ...cities.map((c) => ({ value: c, label: c })),
            ]}
          />
          <Combobox
            className="bg-card"
            value={filters.schoolId ?? ""}
            onChange={(schoolId) => set({ schoolId: schoolId || undefined })}
            placeholder="Всички училища"
            searchPlaceholder="Търсене на училище…"
            options={[
              { value: "", label: "Всички училища" },
              ...schoolOptions.map(([id, name]) => ({ value: id, label: name })),
            ]}
          />
        </div>
      </div>

      {participants.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : participants.isError ? (
        <p className="py-12 text-center text-sm text-destructive">
          Неуспешно зареждане на участниците.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <FilterChip
              active={!filters.written}
              count={all.length}
              onClick={() => set({ written: undefined })}
            >
              Всички
            </FilterChip>
            <FilterChip
              active={filters.written === "no"}
              count={all.length - writtenCount}
              onClick={() =>
                set({ written: filters.written === "no" ? undefined : "no" })
              }
            >
              Ненаписани
            </FilterChip>
            <FilterChip
              active={filters.written === "yes"}
              count={writtenCount}
              onClick={() =>
                set({ written: filters.written === "yes" ? undefined : "yes" })
              }
            >
              Написани
            </FilterChip>
            <span className="mx-1 h-4 w-px bg-border" aria-hidden />
            <FilterChip
              active={filters.handwritten === "yes"}
              count={handwrittenCount}
              onClick={() =>
                set({
                  handwritten: filters.handwritten === "yes" ? undefined : "yes",
                })
              }
            >
              Ръкописни
            </FilterChip>
            <span className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
              Показани {rows.length} от {all.length}
              {hasFilters ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setFilters({})}
                >
                  <X /> Изчисти
                </Button>
              ) : null}
            </span>
          </div>
          <OpsTable
            columns={columns}
            rows={rows}
            rowKey={(r) => r.p.id}
            rowTint={(r) =>
              r.p.certificates?.certificateWritten ? "bg-success/10" : ""
            }
            primaryColumnId="name"
            emptyLabel="Няма участници по тези филтри."
          />
        </>
      )}
    </div>
  );
}
