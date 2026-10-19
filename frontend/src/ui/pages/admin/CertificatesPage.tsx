import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { toast } from "sonner";
import { useQueries } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { useCategories } from "@/application/events";
import { qk } from "@/application/queryKeys";
import {
  useAdminUpdateRegistration,
  useEventParticipants,
} from "@/application/registrations";
import { useSchools } from "@/application/schools";
import {
  isCancelledRegistrationStatus,
  type EventParticipant,
} from "@/core/entities";
import type { AdminRegistrationUpdate } from "@/core/ports";
import { gateways } from "@/services/container";
import { OpsTable } from "@/ui/components/accommodation/OpsTable";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { Input } from "@/ui/components/ui/input";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

interface Row {
  p: EventParticipant;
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
  /** Inside the scope's tie-inclusive top-N (laureate). */
  top: boolean;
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
  written?: string;
  /** `yes` | `no` */
  handwritten?: string;
}

const SELECT =
  "h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm sm:w-auto sm:max-w-56";

function haystack(r: Row): string {
  const pp = r.p.participant;
  return [
    r.p.registration.code,
    r.name,
    pp?.givenName,
    pp?.familyName,
    pp?.email,
    pp?.phone,
    r.grade === null ? null : String(r.grade),
    r.city,
    r.school,
    r.category,
    r.subcategory,
    r.rank === null ? null : String(r.rank),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function matches(r: Row, f: Filters): boolean {
  const reg = r.p.registration;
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
  if (!yesNo(f.written, reg.certificateWritten)) return false;
  if (!yesNo(f.handwritten, reg.handwrittenCertificate)) return false;
  const t = f.search?.trim().toLowerCase();
  if (!t) return true;
  // Every token must appear, so "иван пловдив" narrows.
  const h = haystack(r);
  return t.split(/\s+/).every((token) => h.includes(token));
}

const uniqueSorted = <T,>(values: T[]) =>
  [...new Set(values)].sort((a, b) =>
    typeof a === "number" && typeof b === "number"
      ? a - b
      : String(a).localeCompare(String(b), "bg"),
  );

/**
 * Worklist for the people writing certificates: every competing student with
 * their school, city and rank, plus the two flags they flip while working
 * (certificate written / must be handwritten).
 */
export function CertificatesPage() {
  const { eventId } = useScopedEvent();
  const participants = useEventParticipants(eventId || undefined);
  const categories = useCategories(eventId || undefined);
  const schools = useSchools();
  const update = useAdminUpdateRegistration(eventId);
  const [filters, setFilters] = useState<Filters>({});
  const set = (patch: Filters) => setFilters((f) => ({ ...f, ...patch }));

  const subcategoryQueries = useQueries({
    queries: (categories.data ?? []).map((c) => ({
      queryKey: qk.subcategories(c.id),
      queryFn: () => gateways.categories.listSubcategories(c.id),
    })),
  });
  // Rank comes from the scoring engine, one results call per scored category.
  const results = useQueries({
    queries: (categories.data ?? [])
      .filter((c) => c.scoreTemplate)
      .map((c) => ({
        queryKey: qk.categoryResults(eventId, c.id),
        queryFn: () => gateways.scoringResults.categoryResults(eventId, c.id),
        enabled: Boolean(eventId),
      })),
  });

  const subcategories = subcategoryQueries.flatMap((q) => q.data ?? []);
  const subcategoryName = new Map(subcategories.map((s) => [s.id, s.name]));
  const categoryName = new Map(
    (categories.data ?? []).map((c) => [c.id, c.name]),
  );
  const schoolById = useMemo(
    () => new Map((schools.data ?? []).map((s) => [s.id, s])),
    [schools.data],
  );
  const rankById = new Map(
    results.flatMap((r) =>
      (r.data?.results.participants ?? []).map(
        (p) => [p.registrationId, p.rank] as const,
      ),
    ),
  );
  const topIds = new Set(
    results.flatMap((r) => r.data?.results.topNRegistrationIds ?? []),
  );

  const all: Row[] = (participants.data ?? [])
    .filter(
      (p) =>
        p.registration.categoryId &&
        !isCancelledRegistrationStatus(p.registration.status),
    )
    .map((p) => {
      const reg = p.registration;
      const school = reg.schoolId ? schoolById.get(reg.schoolId) : undefined;
      return {
        p,
        name:
          p.participant?.name ?? p.participant?.username ?? reg.logtoSubject,
        grade: reg.grade,
        city: reg.settlement ?? school?.settlement ?? "",
        schoolId: reg.schoolId,
        school: school ? (school.shortName ?? school.fullName) : "",
        categoryId: reg.categoryId!,
        category: categoryName.get(reg.categoryId!) ?? "",
        subcategoryId: reg.subcategoryId,
        subcategory: reg.subcategoryId
          ? (subcategoryName.get(reg.subcategoryId) ?? "")
          : "",
        rank: rankById.get(reg.id) ?? null,
        top: topIds.has(reg.id),
      };
    })
    // Default order for writing: category, then best rank first.
    .sort(
      (a, b) =>
        a.category.localeCompare(b.category, "bg") ||
        (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
        a.name.localeCompare(b.name, "bg"),
    );

  const rows = all.filter((r) => matches(r, filters));
  const writtenCount = all.filter(
    (r) => r.p.registration.certificateWritten,
  ).length;
  const hasFilters = Object.values(filters).some(Boolean);

  const cities = uniqueSorted(all.map((r) => r.city).filter(Boolean));
  const grades = uniqueSorted(
    all.map((r) => r.grade).filter((g): g is number => g !== null),
  );
  const schoolOptions = uniqueSorted(
    all.filter((r) => r.schoolId).map((r) => `${r.school}\u0000${r.schoolId}`),
  ).map((v) => v.split("\u0000") as [string, string]);
  const subcategoryOptions = subcategories.filter(
    (s) => !filters.categoryId || s.categoryId === filters.categoryId,
  );

  function toggle(id: string, input: AdminRegistrationUpdate) {
    update.mutate(
      { id, input },
      {
        onError: (e) =>
          toast.error(e instanceof Error ? e.message : "Неуспешна промяна"),
      },
    );
  }
  const pendingId = update.isPending ? update.variables?.id : undefined;

  const columns: ColumnDef<Row>[] = [
    {
      id: "code",
      header: "ИД",
      size: 90,
      accessorFn: (r) => r.p.registration.code,
      cell: ({ row }) => (
        <span className="font-mono tabular-nums">
          {row.original.p.registration.code}
        </span>
      ),
    },
    {
      id: "name",
      header: "ИМЕ",
      accessorFn: (r) => r.name,
      cell: ({ row }) => (
        <span className="font-medium">{row.original.name}</span>
      ),
    },
    { id: "grade", header: "КЛАС", size: 80, accessorFn: (r) => r.grade ?? "" },
    { id: "city", header: "ГРАД", size: 140, accessorFn: (r) => r.city || "—" },
    { id: "school", header: "УЧИЛИЩЕ", accessorFn: (r) => r.school || "—" },
    {
      id: "category",
      header: "КАТЕГОРИЯ",
      size: 170,
      accessorFn: (r) => r.category,
      cell: ({ row }) => (
        <div className="leading-tight">
          <div>{row.original.category}</div>
          {row.original.subcategory ? (
            <div className="text-xs text-muted-foreground">
              {row.original.subcategory}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      id: "rank",
      header: "КЛАСИРАНЕ",
      size: 130,
      // Unranked sorts last in ascending order.
      accessorFn: (r) => r.rank ?? Number.MAX_SAFE_INTEGER,
      cell: ({ row }) =>
        row.original.rank === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span
            className={
              row.original.top
                ? "inline-flex min-w-10 justify-center rounded-md bg-primary px-2 py-1 text-base font-black tabular-nums text-primary-foreground"
                : "inline-flex min-w-10 justify-center rounded-md bg-[color-mix(in_oklab,var(--primary)_14%,transparent)] px-2 py-1 text-base font-black tabular-nums text-primary"
            }
            title={row.original.top ? "Отличен" : undefined}
          >
            {row.original.rank}
          </span>
        ),
    },
    {
      id: "handwritten",
      header: "РЪКОПИСЕН",
      size: 125,
      accessorFn: (r) => r.p.registration.handwrittenCertificate,
      cell: ({ row }) => {
        const reg = row.original.p.registration;
        return (
          <Checkbox
            className="size-5"
            aria-label={`Ръкописен сертификат за ${row.original.name}`}
            checked={reg.handwrittenCertificate}
            disabled={pendingId === reg.id}
            onCheckedChange={(checked) =>
              toggle(reg.id, { handwrittenCertificate: checked === true })
            }
          />
        );
      },
    },
    {
      id: "written",
      header: "НАПИСАН",
      size: 115,
      accessorFn: (r) => r.p.registration.certificateWritten,
      cell: ({ row }) => {
        const reg = row.original.p.registration;
        return (
          <Checkbox
            className="size-5"
            aria-label={`Написан сертификат за ${row.original.name}`}
            checked={reg.certificateWritten}
            disabled={pendingId === reg.id}
            onCheckedChange={(checked) =>
              toggle(reg.id, { certificateWritten: checked === true })
            }
          />
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Събитие"
        title="Сертификати"
        description="Списък за писане на сертификати: класиране, училище и отметка за написан сертификат."
        actions={
          <span className="rounded-full bg-[color-mix(in_oklab,var(--success)_16%,transparent)] px-3 py-1 text-sm font-bold text-[var(--success)]">
            {writtenCount} / {all.length} написани
          </span>
        }
      />

      <div className="space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.search ?? ""}
            onChange={(e) => set({ search: e.target.value })}
            placeholder="Търсене по ИД, име, град, училище, категория…"
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className={SELECT}
            aria-label="Категория"
            value={filters.categoryId ?? ""}
            onChange={(e) =>
              set({ categoryId: e.target.value || undefined, subcategoryId: undefined })
            }
          >
            <option value="">Всички категории</option>
            {(categories.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            className={SELECT}
            aria-label="Подкатегория"
            value={filters.subcategoryId ?? ""}
            disabled={subcategoryOptions.length === 0}
            onChange={(e) => set({ subcategoryId: e.target.value || undefined })}
          >
            <option value="">Всички подкатегории</option>
            {subcategoryOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            className={SELECT}
            aria-label="Клас"
            value={filters.grade ?? ""}
            onChange={(e) => set({ grade: e.target.value || undefined })}
          >
            <option value="">Всички класове</option>
            {grades.map((g) => (
              <option key={g} value={g}>
                {g} клас
              </option>
            ))}
          </select>

          <select
            className={SELECT}
            aria-label="Класиране"
            value={filters.ranking ?? ""}
            onChange={(e) => set({ ranking: e.target.value || undefined })}
          >
            <option value="">Всяко класиране</option>
            <option value="top">Отличени</option>
            <option value="ranked">С класиране</option>
            <option value="unranked">Без класиране</option>
          </select>

          <select
            className={SELECT}
            aria-label="Град"
            value={filters.city ?? ""}
            onChange={(e) => set({ city: e.target.value || undefined })}
          >
            <option value="">Всички градове</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            className={SELECT}
            aria-label="Училище"
            value={filters.schoolId ?? ""}
            onChange={(e) => set({ schoolId: e.target.value || undefined })}
          >
            <option value="">Всички училища</option>
            {schoolOptions.map(([name, id]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>

          <select
            className={SELECT}
            aria-label="Написан сертификат"
            value={filters.written ?? ""}
            onChange={(e) => set({ written: e.target.value || undefined })}
          >
            <option value="">Написан: всички</option>
            <option value="no">Ненаписани</option>
            <option value="yes">Написани</option>
          </select>

          <select
            className={SELECT}
            aria-label="Ръкописен сертификат"
            value={filters.handwritten ?? ""}
            onChange={(e) => set({ handwritten: e.target.value || undefined })}
          >
            <option value="">Ръкописен: всички</option>
            <option value="yes">Ръкописни</option>
            <option value="no">Неръкописни</option>
          </select>
          {hasFilters ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFilters({})}
            >
              <X /> Изчисти
            </Button>
          ) : null}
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
          <p className="text-sm text-muted-foreground">
            Показани {rows.length} от {all.length}
          </p>
          <OpsTable
            columns={columns}
            rows={rows}
            rowKey={(r) => r.p.registration.id}
            rowTint={(r) =>
              r.p.registration.certificateWritten ? "bg-success/10" : ""
            }
            primaryColumnId="name"
            emptyLabel="Няма участници по тези филтри."
          />
        </>
      )}
    </div>
  );
}
