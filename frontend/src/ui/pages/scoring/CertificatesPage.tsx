import { useEffect, useState, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { useQueries } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { useCategories } from "@/application/events";
import { qk } from "@/application/queryKeys";
import {
  useCertificateLiveChanges,
  useParticipantRows,
  useSetCertificateFlags,
} from "@/application/registrations";
import { PARTICIPATION_ROLE_LABELS, type ParticipantRowDto } from "@/core/entities";
import type { CertificateUpdate } from "@/core/ports";
import { gateways } from "@/services/container";
import { OpsTable } from "@/ui/components/accommodation/OpsTable";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { FilterBar } from "@/ui/components/filters/FilterBar";
import { FilterChip, FilterSelect } from "@/ui/components/filters/ListFilters";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { ModuleTabsList, ModuleTabsTrigger } from "@/ui/components/admin/ModuleTabs";
import { Tabs } from "@/ui/components/ui/tabs";
import { LeavingRing } from "@/ui/components/LeavingRing";
import { LiveRefreshIndicator } from "@/ui/components/LiveRefreshIndicator";
import { useIsMobile } from "@/ui/hooks/use-mobile";
import { useLiveHighlight } from "@/ui/hooks/useLiveHighlight";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

interface Row {
  p: ParticipantRowDto;
  name: string;
  role: string;
  grade: number | null;
  city: string;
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
  /** Set on the „Не ученици“ tab. */
  others?: boolean;
  role?: string;
  categoryId?: string;
  subcategoryId?: string;
  grade?: string;
  /** `top` | `ranked` | `unranked` */
  ranking?: string;
  /** `yes` | `no` */
  attended?: string;
  /** `yes` | `no` */
  written?: string;
  /** `yes` only — the chip narrows to handwritten certificates. */
  handwritten?: string;
}

const RANK_BADGE =
  "inline-flex min-w-9 justify-center rounded-md px-2 py-0.5 text-base font-black tabular-nums";

function haystack(r: Row): string {
  return [
    r.p.basics.code,
    r.name,
    r.p.basics.participationRole === "student" ? null : r.role,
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
  if (f.role && r.p.basics.participationRole !== f.role) return false;
  if (f.subcategoryId && r.subcategoryId !== f.subcategoryId) return false;
  if (f.grade && String(r.grade) !== f.grade) return false;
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

/** The category tab that shows every category. */
const ALL = "__all__";
/** The tab of the adults who came with the students. */
const OTHERS = "__others__";

/** The filters that the tab sets, not ones to clear. */
const TAB_FILTERS: (keyof Filters)[] = ["categoryId", "others"];

/** Columns only competing students have. */
const STUDENT_COLUMNS = ["grade", "category", "rank"];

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
 * (certificate written / must be handwritten). „Не ученици“ lists the other
 * registrations, except those of the event's team and jury. Flags, rank and
 * laureate come from the participant list's Certificates group.
 */
export function CertificatesPage() {
  const isMobile = useIsMobile();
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
  const toRow = (p: ParticipantRowDto): Row => {
    const { basics } = p;
    return {
      p,
      name: fullName(basics),
      role: PARTICIPATION_ROLE_LABELS[basics.participationRole],
      grade: basics.grade,
      city: basics.settlement ?? basics.school?.settlement ?? "",
      school: basics.school?.name ?? "",
      categoryId: basics.categoryId ?? "",
      category: basics.categoryId
        ? (categoryName.get(basics.categoryId) ?? "")
        : "",
      subcategoryId: basics.subcategoryId,
      subcategory: basics.subcategoryId
        ? (subcategoryName.get(basics.subcategoryId) ?? "")
        : "",
      rank: p.certificates?.rank ?? null,
      top: p.certificates?.laureate ?? false,
      attended: p.certificates?.attended ?? false,
    };
  };
  const list = participants.data?.participants ?? [];
  const students: Row[] = list
    .filter((p) => p.basics.categoryId)
    .map(toRow)
    // Default order for writing: category, then best rank first.
    .sort(
      (a, b) =>
        byBg(a.category, b.category) ||
        (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
        byBg(a.name, b.name),
    );
  // Everyone else who registered; the event's team and jury get none.
  const others: Row[] = list
    .filter(
      (p) =>
        p.basics.participationRole !== "student" && !p.certificates?.teamOrJury,
    )
    .map(toRow)
    .sort((a, b) => byBg(a.role, b.role) || byBg(a.name, b.name));

  const tab = filters.others ? OTHERS : (filters.categoryId ?? ALL);
  // Counts follow the tab.
  const inTab = filters.others
    ? others
    : filters.categoryId
      ? students.filter((r) => r.categoryId === filters.categoryId)
      : students;
  const live = useLiveHighlight();
  // Changed by another desk while on screen: stays while highlighted.
  const rows = inTab.filter((r) => live.isKept(r.p.id) || matches(r, filters));
  useEffect(() => live.setVisible(rows.map((r) => r.p.id)));
  /** Kept on screen only while highlighted: a ring counts down to its going. */
  const leavingRing = (r: Row) =>
    live.isKept(r.p.id) && !matches(r, filters) ? (
      <LeavingRing startedAt={live.startedAt(r.p.id)} />
    ) : null;
  const writtenCount = inTab.filter(
    (r) => r.p.certificates?.certificateWritten,
  ).length;
  const handwrittenCount = inTab.filter(
    (r) => r.p.certificates?.handwrittenCertificate,
  ).length;
  const hasFilters = Object.entries(filters).some(
    ([key, value]) => !TAB_FILTERS.includes(key as keyof Filters) && Boolean(value),
  );

  // Filter options come from the people actually on the list, not catalogs.
  const grades = [
    ...new Set(students.map((r) => r.grade).filter((g) => g !== null)),
  ].sort((a, b) => a - b);
  const roles = [
    ...new Set(others.map((r) => r.p.basics.participationRole)),
  ].map((role) => ({ value: role, label: PARTICIPATION_ROLE_LABELS[role] }));
  const subcategoryOptions = filters.categoryId
    ? subcategories.filter((s) => s.categoryId === filters.categoryId)
    : [];

  // Rows being saved; what the other desks tick shows within seconds.
  const [saving, setSaving] = useState<ReadonlySet<string>>(() => new Set());
  const liveStatus = useCertificateLiveChanges(eventId, Boolean(participants.data), {
    saving,
    onChanged: live.highlight,
  });

  async function toggle(id: string, input: CertificateUpdate) {
    setSaving((prev) => new Set(prev).add(id));
    try {
      // Each click awaits its own call: `mutate`'s callbacks fire only for the latest.
      await setFlags.mutateAsync({ id, input });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Неуспешна промяна");
    } finally {
      setSaving((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  // Each tab keeps only the filters that apply to its people.
  const changeTab = (id: string) =>
    setFilters((f) => ({
      search: f.search,
      attended: f.attended,
      written: f.written,
      handwritten: f.handwritten,
      ...(id === OTHERS
        ? { others: true, role: f.role }
        : {
            categoryId: id === ALL ? undefined : id,
            grade: f.grade,
            ranking: f.ranking,
          }),
    }));

  const allColumns: ColumnDef<Row>[] = [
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
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5">
          {row.original.name ? (
            <span className="font-medium">{row.original.name}</span>
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
          {leavingRing(row.original)}
        </span>
      ),
    },
    {
      id: "role",
      header: "РОЛЯ",
      size: 160,
      accessorFn: (r) => r.role,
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
              void toggle(p.id, { handwrittenCertificate: checked === true })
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
              void toggle(p.id, { certificateWritten: checked === true })
            }
          />
        );
      },
    },
  ];
  const columns = allColumns.filter((column) =>
    filters.others
      ? !STUDENT_COLUMNS.includes(column.id!)
      : column.id !== "role",
  );

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Оценяване"
        title="Сертификати"
        // On a phone beside the title; on a computer beside the count.
        badge={isMobile ? <LiveRefreshIndicator status={liveStatus} /> : undefined}
        description="Списък за писане на сертификати: класиране, училище и отметка за написан сертификат. В „Не ученици“ са останалите регистрирани без екипа и журито."
        actions={
          <div className="flex items-center gap-2">
            {isMobile ? null : <LiveRefreshIndicator status={liveStatus} />}
            <span className="rounded-full bg-[color-mix(in_oklab,var(--success)_16%,transparent)] px-3 py-1 text-sm font-bold text-[var(--success)]">
              {writtenCount} / {inTab.length} написани
            </span>
          </div>
        }
      />

      {/* On a phone the tab is a dropdown in the filters instead. */}
      {isMobile ? null : (
        <Tabs value={tab} onValueChange={changeTab}>
          <ModuleTabsList>
            <ModuleTabsTrigger value={ALL}>Всички</ModuleTabsTrigger>
            {(categories.data ?? []).map((c) => (
              <ModuleTabsTrigger key={c.id} value={c.id}>
                {c.name}
              </ModuleTabsTrigger>
            ))}
            <ModuleTabsTrigger value={OTHERS}>Не ученици</ModuleTabsTrigger>
          </ModuleTabsList>
        </Tabs>
      )}

      <FilterBar
        search={{
          value: filters.search ?? "",
          onChange: (search) => set({ search }),
          placeholder: "Търсене по ИД, име, град, училище, категория…",
        }}
      >
        {isMobile ? (
          <FilterSelect
            label="Категория"
            allLabel="Всички категории"
            value={tab === ALL ? undefined : tab}
            onChange={(id) => changeTab(id ?? ALL)}
            options={[
              ...(categories.data ?? []).map((c) => ({ value: c.id, label: c.name })),
              { value: OTHERS, label: "Не ученици" },
            ]}
          />
        ) : null}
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
        {filters.others ? (
          <FilterSelect
            label="Роля"
            allLabel="Всички роли"
            value={filters.role}
            onChange={(role) => set({ role })}
            options={roles}
          />
        ) : (
          <>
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
          </>
        )}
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
      </FilterBar>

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
              count={inTab.length}
              onClick={() => set({ written: undefined })}
            >
              Всички
            </FilterChip>
            <FilterChip
              active={filters.written === "no"}
              count={inTab.length - writtenCount}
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
              Показани {rows.length} от {inTab.length}
              {hasFilters ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setFilters({
                      categoryId: filters.categoryId,
                      others: filters.others,
                    })
                  }
                >
                  <X /> Изчисти
                </Button>
              ) : null}
            </span>
          </div>
          {isMobile ? (
            <CertificateCards
              rows={rows}
              others={Boolean(filters.others)}
              isSaving={(r) => saving.has(r.p.id)}
              isHighlighted={(r) => live.isHighlighted(r.p.id)}
              leavingRing={leavingRing}
              onToggle={(r, input) => void toggle(r.p.id, input)}
            />
          ) : (
            <OpsTable
              columns={columns}
              rows={rows}
              rowKey={(r) => r.p.id}
              rowTint={(r) =>
                [
                  r.p.certificates?.certificateWritten ? "bg-success/10" : "",
                  live.isHighlighted(r.p.id) ? "live-highlight-bg" : "",
                ].join(" ")
              }
              rowOverlay={(r) => (live.isHighlighted(r.p.id) ? "live-highlight-ring" : "")}
              primaryColumnId="name"
              emptyLabel={
                filters.others
                  ? "Няма регистрирани по тези филтри."
                  : "Няма участници по тези филтри."
              }
            />
          )}
        </>
      )}
    </div>
  );
}

/** Came to the competition or not. */
function AttendedChip({ attended }: { attended: boolean }) {
  return attended ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_oklab,var(--success)_16%,transparent)] px-2 py-0.5 text-xs font-semibold text-[var(--success)]">
      <Check className="size-3.5" /> Дошъл
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
      <X className="size-3.5" /> Не е дошъл
    </span>
  );
}

/** Phone: one card per person, the two flags full-width tap targets. */
function CertificateCards({
  rows,
  others,
  isSaving,
  isHighlighted,
  leavingRing,
  onToggle,
}: {
  rows: Row[];
  /** The „Не ученици“ list: a role instead of grade, category and rank. */
  others: boolean;
  isSaving: (r: Row) => boolean;
  /** Changed by another desk a moment ago. */
  isHighlighted: (r: Row) => boolean;
  /** The countdown beside the name of a row about to leave the filters. */
  leavingRing: (r: Row) => ReactNode;
  onToggle: (r: Row, input: CertificateUpdate) => void;
}) {
  if (rows.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        {others ? "Няма регистрирани по тези филтри." : "Няма участници по тези филтри."}
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {rows.map((r) => {
        const written = r.p.certificates?.certificateWritten ?? false;
        const handwritten = r.p.certificates?.handwrittenCertificate ?? false;
        const where = others
          ? r.role
          : [r.category, r.subcategory, r.grade === null ? null : `${r.grade} клас`]
              .filter(Boolean)
              .join(" · ");
        const school = [r.school, r.city].filter(Boolean).join(", ");
        return (
          <li
            key={r.p.id}
            className={`space-y-3 rounded-lg border border-border bg-card p-3 ${written ? "bg-success/10" : ""} ${isHighlighted(r) ? "live-highlight" : ""}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-semibold break-words">
                  {r.name || "—"}
                  {leavingRing(r)}
                </div>
                {where ? (
                  <div className="text-xs text-muted-foreground">{where}</div>
                ) : null}
                {school ? (
                  <div className="text-xs text-muted-foreground">{school}</div>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="font-mono text-sm font-medium tabular-nums">
                  {r.p.basics.code}
                </span>
                {!others && r.rank !== null ? (
                  <span
                    className={`${RANK_BADGE} ${r.top ? "bg-primary text-primary-foreground" : "bg-[color-mix(in_oklab,var(--primary)_14%,transparent)] text-primary"}`}
                    title={r.top ? "Отличен" : "Класиране"}
                  >
                    {r.rank}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <AttendedChip attended={r.attended} />
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant={handwritten ? "default" : "outline"}
                className="min-h-11 flex-1"
                disabled={isSaving(r)}
                aria-pressed={handwritten}
                onClick={() => onToggle(r, { handwrittenCertificate: !handwritten })}
              >
                {handwritten ? <Check /> : null} Ръкописен
              </Button>
              <Button
                type="button"
                variant={written ? "secondary" : "default"}
                className="min-h-11 flex-[2]"
                disabled={isSaving(r)}
                aria-pressed={written}
                onClick={() => onToggle(r, { certificateWritten: !written })}
              >
                {written ? (
                  <>
                    <Check /> Написан
                  </>
                ) : (
                  "Отбележи като написан"
                )}
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
