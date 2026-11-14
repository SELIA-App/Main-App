import { useEffect, useState, type ReactNode } from "react";
import { Check, Maximize2, Minimize2, X } from "lucide-react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { toast } from "sonner";
import { useQueries } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { useCategories } from "@/application/events";
import { qk } from "@/application/queryKeys";
import {
  useCertificateLiveChanges,
  useParticipantRows,
  useSetCertificate,
} from "@/application/registrations";
import {
  PARTICIPATION_ROLE_LABELS,
  type CertificateStatus,
  type ParticipantRowDto,
} from "@/core/entities";
import { CertificateStatusSwitch } from "@/ui/components/scoring/CertificateStatusSwitch";
import { gateways } from "@/services/container";
import { OpsTable } from "@/ui/components/accommodation/OpsTable";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { FilterBar } from "@/ui/components/filters/FilterBar";
import { FilterChip, FilterSelect } from "@/ui/components/filters/ListFilters";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { LeavingRing } from "@/ui/components/LeavingRing";
import { LiveRefreshIndicator } from "@/ui/components/LiveRefreshIndicator";
import { useIsMobile } from "@/ui/hooks/use-mobile";
import { useLiveHighlight } from "@/ui/hooks/useLiveHighlight";
import {
  certificateTarget,
  isWritten,
  tabLines,
  type CertificateLine,
  type CertificateTab,
} from "@/ui/lib/certificateLines";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
import { categoryTabs, isInTab } from "@/ui/lib/categoryTabs";

/** One line of the list: a participation of a person, marked on its own. */
interface Row {
  p: ParticipantRowDto;
  line: CertificateLine;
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
  /** The category tab's key (a category, or one of its age groups). */
  tab?: string;
  grade?: string;
  /** `top` | `ranked` | `unranked` */
  ranking?: string;
  /** `yes` | `no` */
  attended?: string;
  /** `yes` | `no` (still to write) | `hand` (written by hand) | `none` (not needed) */
  written?: string;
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

/** The quick filters over the certificate's state, by their `written` value. */
const WRITTEN_FILTERS: Record<string, (status: CertificateStatus) => boolean> = {
  no: (status) => status === "not_written",
  yes: isWritten,
  hand: (status) => status === "handwritten",
  none: (status) => status === "not_needed",
};

function matches(r: Row, f: Filters): boolean {
  const yesNo = (v: string | undefined, actual: boolean) =>
    !v || actual === (v === "yes");
  if (f.role && r.p.basics.participationRole !== f.role) return false;
  if (f.grade && String(r.grade) !== f.grade) return false;
  if (f.ranking === "top" && !r.top) return false;
  if (f.ranking === "ranked" && r.rank === null) return false;
  if (f.ranking === "unranked" && r.rank !== null) return false;
  if (!yesNo(f.attended, r.attended)) return false;
  if (f.written && !WRITTEN_FILTERS[f.written]?.(r.line.certificateStatus)) {
    return false;
  }
  const t = f.search?.trim().toLowerCase();
  if (!t) return true;
  // Every token must appear, so "иван пловдив" narrows.
  const h = haystack(r);
  return t.split(/\s+/).every((token) => h.includes(token));
}

/** A written certificate's row is green; a not-needed one's is greyed. */
const certificateTint = (status: CertificateStatus) =>
  isWritten(status) ? "bg-success/10" : status === "not_needed" ? "bg-muted/70" : "";

/** A line's key: a person has one line per participation. */
const keyOf = (r: Row) => r.line.participationId;

/** The category tab that shows every category. */
const ALL = "__all__";
/** The tab of the adults who came with the students. */
const OTHERS = "__others__";
/** „Не ученици“ in the URL's `category`. */
const OTHERS_PARAM = "others";

/** The filters that the tab sets, not ones to clear. */
const TAB_FILTERS: (keyof Filters)[] = ["tab", "others"];

/** Shown for the certificate for taking part where a category would be. */
const TAKING_PART = "За участие";

/** Columns only competing students have. */
const STUDENT_COLUMNS = ["category", "rank"];

const byBg = (a: string, b: string) => a.localeCompare(b, "bg");

/**
 * The table ends at the window's bottom so only it scrolls, not the page; it
 * keeps at least this height (a handful of rows) on very short windows.
 */
const TABLE_MIN_HEIGHT = 240;

/**
 * Worklist for the people writing certificates: one line per participation in
 * a category, with the person's school, city and that participation's own rank,
 * and the certificate's state they set while working (not written, written,
 * written by hand, or not needed). „Не ученици“
 * lists only the certificate for taking part, one line per non-student except
 * the event's team and jury; „Всички“ lists both. The mark, rank and laureate status come from the
 * participant list's Certificates group, per participation.
 */
export function CertificatesPage() {
  const isMobile = useIsMobile();
  const { eventId, eventSlug } = useScopedEvent();
  const participants = useParticipantRows(eventId || undefined);
  const categories = useCategories(eventId || undefined);
  const setCertificate = useSetCertificate(eventId);
  const search = useSearch({ strict: false }) as { expanded?: true; category?: string };
  // The chosen category comes from the URL and goes back into it.
  const [filters, setFilters] = useState<Filters>(() =>
    search.category === OTHERS_PARAM
      ? { others: true }
      : { tab: search.category },
  );
  const navigate = useNavigate();
  const category = filters.others ? OTHERS_PARAM : filters.tab;
  useEffect(() => {
    if (category === search.category) return;
    void navigate({
      to: "/scoring/$eventSlug/certificates",
      params: { eventSlug },
      search: (prev: object) => ({ ...prev, category }),
      replace: true,
    });
  }, [category, search.category, eventSlug, navigate]);
  // „Цял екран“: the module's menu closes and the table takes the room; in the
  // URL, so Back leaves it.
  const fullScreen = search.expanded === true;
  const setFullScreen = (expanded: boolean) =>
    void navigate({
      to: "/scoring/$eventSlug/certificates",
      params: { eventSlug },
      search: (prev: object) => ({ ...prev, expanded: expanded || undefined }),
    });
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
  const toRow = (p: ParticipantRowDto, line: CertificateLine): Row => {
    const { basics } = p;
    return {
      p,
      line,
      // The name only — never the participant code standing in for it.
      name: basics.shortName ?? "",
      role: PARTICIPATION_ROLE_LABELS[basics.participationRole],
      grade: basics.grade,
      city: basics.settlement ?? basics.school?.settlement ?? "",
      school: basics.school?.name ?? "",
      categoryId: line.categoryId ?? "",
      category: line.categoryId
        ? (categoryName.get(line.categoryId) ?? line.categoryName ?? "")
        : "",
      subcategoryId: line.subcategoryId,
      subcategory: line.subcategoryId
        ? (subcategoryName.get(line.subcategoryId) ?? "")
        : "",
      rank: line.rank,
      top: line.laureate,
      attended: line.attended,
    };
  };
  const list = participants.data?.participants ?? [];
  const rowsOf = (tabToShow: CertificateTab): Row[] => {
    const byRegistration = new Map(list.map((p) => [p.id, p]));
    return tabLines(list, tabToShow).map((line) =>
      toRow(byRegistration.get(line.registrationId)!, line),
    );
  };
  // The certificate for taking part, one per non-student; the event's team and jury get none.
  const byRole = (a: Row, b: Row) => byBg(a.role, b.role) || byBg(a.name, b.name);
  const others: Row[] = rowsOf({ kind: "others" }).sort(byRole);
  // Every certificate: a line per participation in a category (a student in two
  // categories has two), then the certificates for taking part.
  const everyone: Row[] = rowsOf({ kind: "all" }).sort((a, b) => {
    const aTakingPart = a.line.categoryId === null;
    const bTakingPart = b.line.categoryId === null;
    if (aTakingPart !== bTakingPart) return aTakingPart ? 1 : -1;
    if (aTakingPart) return byRole(a, b);
    // Default order for writing: category, then best rank first.
    return (
      byBg(a.category, b.category) ||
      (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
      byBg(a.name, b.name)
    );
  });

  // A tab per category, or per age group of one that has them.
  const tabs = categoryTabs(categories.data ?? [], subcategories);
  const categoryTab = tabs.find((t) => t.key === filters.tab);
  const tab = filters.others ? OTHERS : (categoryTab?.key ?? ALL);
  // Counts follow the tab.
  const inTab = filters.others
    ? others
    : categoryTab
      ? everyone.filter((r) => isInTab(categoryTab, r.categoryId, r.subcategoryId))
      : everyone;
  const live = useLiveHighlight();
  // Changed by another desk while on screen: stays while highlighted.
  const rows = inTab.filter((r) => live.isKept(keyOf(r)) || matches(r, filters));
  useEffect(() => live.setVisible(rows.map(keyOf)));
  /** Kept on screen only while highlighted: a ring counts down to its going. */
  const leavingRing = (r: Row) =>
    live.isKept(keyOf(r)) && !matches(r, filters) ? (
      <LeavingRing startedAt={live.startedAt(keyOf(r))} />
    ) : null;
  // A handwritten certificate counts as written; a not-needed one as neither.
  const countOf = (written: string) =>
    inTab.filter((r) => WRITTEN_FILTERS[written]!(r.line.certificateStatus)).length;
  const hasFilters = Object.entries(filters).some(
    ([key, value]) => !TAB_FILTERS.includes(key as keyof Filters) && Boolean(value),
  );

  // Filter options come from the people actually on the list, not catalogs.
  const grades = [
    ...new Set(everyone.map((r) => r.grade).filter((g) => g !== null)),
  ].sort((a, b) => a - b);
  const roles = [
    ...new Set(inTab.map((r) => r.p.basics.participationRole)),
  ].map((role) => ({ value: role, label: PARTICIPATION_ROLE_LABELS[role] }));

  // Rows being saved; what the other desks tick shows within seconds.
  const [saving, setSaving] = useState<ReadonlySet<string>>(() => new Set());
  const liveStatus = useCertificateLiveChanges(eventId, Boolean(participants.data), {
    saving,
    onChanged: live.highlight,
  });

  async function toggle(r: Row, certificateStatus: CertificateStatus) {
    const id = keyOf(r);
    setSaving((prev) => new Set(prev).add(id));
    try {
      // Each click awaits its own call: `mutate`'s callbacks fire only for the latest.
      await setCertificate.mutateAsync({
        registrationId: r.line.registrationId,
        participationId: r.line.participationId,
        input: { certificateStatus, ...certificateTarget(r.line) },
      });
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
      role: f.role,
      ...(id === OTHERS
        ? { others: true }
        : {
            tab: id === ALL ? undefined : id,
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
      // A student's grade on a second line, under the role.
      cell: ({ row }) => (
        <div className="leading-tight">
          <div>{row.original.role}</div>
          {row.original.p.basics.participationRole === "student" &&
          row.original.grade !== null ? (
            <div className="text-xs text-muted-foreground">
              {row.original.grade} клас
            </div>
          ) : null}
        </div>
      ),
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
          {row.original.line.categoryId === null ? (
            <div className="text-muted-foreground">{TAKING_PART}</div>
          ) : (
            <div>{row.original.category}</div>
          )}
          {/* A tab is one age group already; „Всички“ names it here. */}
          {categoryTab ? null : (
            <div className="text-xs text-muted-foreground">
              {row.original.subcategory}
            </div>
          )}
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
      id: "written",
      header: "СЕРТИФИКАТ",
      size: 290,
      accessorFn: (r) => r.line.certificateStatus,
      cell: ({ row }) => (
        <CertificateStatusSwitch
          label={`Сертификат за ${row.original.name}${row.original.category ? `, ${row.original.category}` : ""}`}
          value={row.original.line.certificateStatus}
          onChange={(status) => void toggle(row.original, status)}
        />
      ),
    },
  ];
  const columns = allColumns.filter(
    (column) => !filters.others || !STUDENT_COLUMNS.includes(column.id!),
  );

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Оценяване"
        title="Сертификати"
        // On a phone beside the title; on a computer beside the count.
        badge={isMobile ? <LiveRefreshIndicator status={liveStatus} /> : undefined}
        descriptionAsInfo
        description="Списък за писане на сертификати: по един ред за всяко участие в категория, с класиране, училище и дали сертификатът е написан и дали е написан на ръка. В „Не ученици“ е сертификатът за участие на всеки, който не е ученик, без екипа и журито. „Всички категории“ събира всички сертификати за събитието."
        actions={
          <div className="flex items-center gap-2">
            {isMobile ? null : <LiveRefreshIndicator status={liveStatus} />}
            {isMobile ? null : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setFullScreen(!fullScreen)}
                className="gap-1.5 font-medium"
              >
                {fullScreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                {fullScreen ? "Затвори цял екран" : "Цял екран"}
              </Button>
            )}
            <span className="rounded-full bg-[color-mix(in_oklab,var(--success)_16%,transparent)] px-3 py-1 text-sm font-bold text-[var(--success)]">
              {/* A not-needed certificate is not one to write. */}
              {countOf("yes")} / {inTab.length - countOf("none")} написани
            </span>
          </div>
        }
      />

      <FilterBar
        search={{
          value: filters.search ?? "",
          onChange: (search) => set({ search }),
          placeholder: "Търсене по ИД, име, град, училище, категория…",
        }}
      >
        {/* The list's category (or age group) comes first. */}
        <FilterSelect
          label="Категория"
          allLabel="Всички категории"
          value={tab === ALL ? undefined : tab}
          onChange={(id) => changeTab(id ?? ALL)}
          options={[
            ...tabs.map((t) => ({ value: t.key, label: t.label })),
            { value: OTHERS, label: "Не ученици" },
          ]}
        />
        {roles.length > 1 ? (
          <FilterSelect
            label="Роля"
            allLabel="Всички роли"
            value={filters.role}
            onChange={(role) => set({ role })}
            options={roles}
          />
        ) : null}
        {filters.others ? null : (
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
              count={countOf("no")}
              onClick={() =>
                set({ written: filters.written === "no" ? undefined : "no" })
              }
            >
              Ненаписани
            </FilterChip>
            <FilterChip
              active={filters.written === "yes"}
              count={countOf("yes")}
              onClick={() =>
                set({ written: filters.written === "yes" ? undefined : "yes" })
              }
            >
              Написани
            </FilterChip>
            <FilterChip
              active={filters.written === "hand"}
              count={countOf("hand")}
              onClick={() =>
                set({ written: filters.written === "hand" ? undefined : "hand" })
              }
            >
              Ръчно написани
            </FilterChip>
            <FilterChip
              active={filters.written === "none"}
              count={countOf("none")}
              onClick={() =>
                set({ written: filters.written === "none" ? undefined : "none" })
              }
            >
              Без сертификат
            </FilterChip>
            <span className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
              Показани {rows.length} от {inTab.length}
              {hasFilters ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setFilters({
                      tab: filters.tab,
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
              showSubcategory={!categoryTab}
              isSaving={(r) => saving.has(keyOf(r))}
              isHighlighted={(r) => live.isHighlighted(keyOf(r))}
              leavingRing={leavingRing}
              onToggle={(r, status) => void toggle(r, status)}
            />
          ) : (
            <OpsTable
              columns={columns}
              rows={rows}
              rowKey={keyOf}
              rowTint={(r) =>
                [
                  certificateTint(r.line.certificateStatus),
                  live.isHighlighted(keyOf(r)) ? "live-highlight-bg" : "",
                ].join(" ")
              }
              rowOverlay={(r) => (live.isHighlighted(keyOf(r)) ? "live-highlight-ring" : "")}
              primaryColumnId="name"
              hoverRows
              fitToViewport
              fitMinHeight={TABLE_MIN_HEIGHT}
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

/** Phone: one card per line, the mark a full-width tap target. */
function CertificateCards({
  rows,
  others,
  showSubcategory,
  isSaving,
  isHighlighted,
  leavingRing,
  onToggle,
}: {
  rows: Row[];
  /** The „Не ученици“ list: a role instead of grade, category and rank. */
  others: boolean;
  /** Off on an age group's tab, which names it already. */
  showSubcategory: boolean;
  isSaving: (r: Row) => boolean;
  /** Changed by another desk a moment ago. */
  isHighlighted: (r: Row) => boolean;
  /** The countdown beside the name of a row about to leave the filters. */
  leavingRing: (r: Row) => ReactNode;
  onToggle: (r: Row, status: CertificateStatus) => void;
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
        const where = others
          ? r.role
          : [
              r.line.categoryId === null ? TAKING_PART : r.category,
              showSubcategory ? r.subcategory : null,
              r.p.basics.participationRole === "student" ? null : r.role,
              r.grade === null ? null : `${r.grade} клас`,
            ]
              .filter(Boolean)
              .join(" · ");
        const school = [r.school, r.city].filter(Boolean).join(", ");
        return (
          <li
            key={keyOf(r)}
            className={`space-y-3 rounded-lg border border-border bg-card p-3 ${certificateTint(r.line.certificateStatus)} ${isHighlighted(r) ? "live-highlight" : ""}`}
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
            <CertificateStatusSwitch
              size="lg"
              label={`Сертификат за ${r.name}${r.category ? `, ${r.category}` : ""}`}
              value={r.line.certificateStatus}
              disabled={isSaving(r)}
              onChange={(status) => onToggle(r, status)}
            />
          </li>
        );
      })}
    </ul>
  );
}
