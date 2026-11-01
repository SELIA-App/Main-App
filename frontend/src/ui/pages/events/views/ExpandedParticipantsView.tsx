import { useEffect, useEffectEvent, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { flexRender, useReactTable, type Updater } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Columns3,
  Download,
  Filter,
  Info,
  LayoutList,
  ListTree,
  Minimize2,
  Palette,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  isCancelledRegistrationStatus,
  type FieldGroup,
  type ParticipantListDto,
  type ParticipantTableReport,
} from "@/core/entities";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { Input } from "@/ui/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/components/ui/popover";
import { useSidebar } from "@/ui/components/ui/sidebar-context";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/components/ui/tooltip";
import {
  availableViews,
  canIncludeCancelled,
  currentView,
  defaultSettings,
  expandedTableConfig,
  expandedTableOptions,
  isDefaultSettings,
  moveColumn,
  readExpandedTable,
  setColumnShown,
  setColumnWidths,
  viewSettings,
  type ExpandedTableConfig,
  type ExpandedTableSettings,
} from "@/ui/lib/expandedParticipantTable";
import {
  COLUMN_OPERATORS,
  FIELD_GROUP_LABELS,
  availableColumns,
  cellAside,
  cellLines,
  fieldGroupOf,
  formatColumnValue,
  type FilterOperator,
  type ParticipantColumn,
  type ParticipantColumnContext,
} from "@/ui/lib/participantColumns";
import {
  MAX_FILTER_DEPTH,
  MAX_SEARCH_LENGTH,
  OPERATOR_LABELS,
  countConditions,
  defaultCondition,
  describeFilterNode,
  emptyFilter,
  isCompleteCondition,
  isFilterGroup,
  pruneFilter,
  type FilterCondition,
  type FilterGroup,
  type FilterNode,
  type FilterRange,
} from "@/ui/lib/participantFilters";
import { DIRECTION_LABELS, toggleSort, type SortCriterion } from "@/ui/lib/participantSorting";
import {
  GROUP_ORDER_LABELS,
  MAX_GROUPING_LEVELS,
  displayLines,
  groupKey,
  groupParticipantRows,
  headingDepth,
  headingLabel,
  participantCount,
  pinnedGroupLines,
  pinnedPushes,
  summarize,
  toggleHeading,
  type DisplayLine,
  type GroupOrder,
  type GroupPath,
  type GroupSummary,
} from "@/ui/lib/participantGrouping";
import { comparedColumns, highlightDifferences, isStudent, type TableHighlight } from "@/ui/lib/participantHighlight";
import { participantTableReport } from "@/ui/lib/participantTableExport";
import {
  ParticipantDetailsSheet,
  type AdminParticipant,
  type ParticipantDetailsActions,
} from "./AdminParticipantsView";

const ROW_HEIGHT = 40;
/** The view picker's value for the default view. */
const DEFAULT_VIEW = "default";
/** A row grows by this, in px, for each line a cell adds (e.g. the route under `Организиран`). */
const LINE_HEIGHT = 20;
/** Keyboard resizing step, in px. */
const RESIZE_STEP = 20;
/** Typing pause, in ms, before the search is written to the URL. */
const SEARCH_DELAY = 300;

const SELECT_CLASS = "h-8 rounded-md border bg-background px-2 text-sm";

/** „Оцвети различните“: a heading or row of the group's common values. */
const COMMON_TONE = "bg-emerald-100 dark:bg-emerald-950";
/** Rows by tone (0 is the common values), and the darker cells where they differ. */
const ROW_TONES = [
  "bg-emerald-50 dark:bg-emerald-950/50",
  "bg-amber-50 dark:bg-amber-950/50",
  "bg-sky-50 dark:bg-sky-950/50",
  "bg-violet-50 dark:bg-violet-950/50",
  "bg-rose-50 dark:bg-rose-950/50",
  "bg-orange-50 dark:bg-orange-950/50",
  "bg-fuchsia-50 dark:bg-fuchsia-950/50",
];
const CELL_TONES = [
  "",
  "bg-amber-200 dark:bg-amber-800/70",
  "bg-sky-200 dark:bg-sky-800/70",
  "bg-violet-200 dark:bg-violet-800/70",
  "bg-rose-200 dark:bg-rose-800/70",
  "bg-orange-200 dark:bg-orange-800/70",
  "bg-fuchsia-200 dark:bg-fuchsia-800/70",
];

export type ExportFormat = "csv" | "xlsx";

/**
 * Closes the sidebar while the expanded table is open and reopens it on the
 * way out if it was open before.
 */
function useCollapsedSidebar() {
  const { open, setOpen } = useSidebar();
  const collapse = useEffectEvent(() => {
    if (open) setOpen(false);
    return open;
  });
  const reopen = useEffectEvent(() => setOpen(true));
  useEffect(() => {
    if (collapse()) return () => reopen();
  }, []);
}

/**
 * The expanded participant table: the whole workspace, with its controls
 * above the table. Its configuration comes from the URL and is independent of
 * the simple table's.
 */
export function ExpandedParticipantsView({
  param,
  list,
  withCancelled,
  context,
  loading,
  error,
  onChange,
  onClose,
  onExport,
  exporting,
  detailsFor,
  ...details
}: ParticipantDetailsActions & {
  /** The `expanded` URL parameter. */
  param: unknown;
  /** The viewer's participant list, with the field groups it carries. */
  list?: ParticipantListDto;
  /** The same list with cancelled registrations, once loaded for a viewer who may see them. */
  withCancelled?: ParticipantListDto;
  context: ParticipantColumnContext;
  loading?: boolean;
  error?: string;
  onChange: (config: ExpandedTableConfig) => void;
  onClose: () => void;
  /** Downloads the table as shown, every group expanded. */
  onExport: (format: ExportFormat, report: ParticipantTableReport) => void;
  /** An export is being prepared. */
  exporting?: boolean;
  /** The participant the details sheet opens for a row. */
  detailsFor: (id: string) => AdminParticipant | null;
}) {
  useCollapsedSidebar();
  const [openedId, setOpenedId] = useState<string | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const groups = list?.groups;
  const available = useMemo(() => availableColumns(groups ?? []), [groups]);
  const { settings, notices } = useMemo(
    () => readExpandedTable(param, available, groups ?? []),
    [param, available, groups],
  );
  const [dismissedNotices, setDismissedNotices] = useState<unknown>(null);
  const save = (next: ExpandedTableSettings) => onChange(expandedTableConfig(next, available));

  const source = settings.includeCancelled ? withCancelled : list;
  const total = useMemo(
    () => source?.participants.filter((row) => settings.includeCancelled || !isCancelledRegistrationStatus(row.basics.status)).length ?? 0,
    [source, settings.includeCancelled],
  );
  const options = useMemo(
    () => source && expandedTableOptions({ rows: source.participants, available, settings, context }),
    [source, available, settings, context],
  );
  const tableGroups = useMemo(
    () => (options ? groupParticipantRows(options.data, { ...settings, available, context }) : []),
    [options, settings, available, context],
  );
  const lines = useMemo(
    () => (options ? displayLines(options.data, tableGroups, settings.collapsed) : []),
    [options, tableGroups, settings.collapsed],
  );
  const summary = useMemo(
    () => (options ? summarize(options.data, available, context) : null),
    [options, available, context],
  );
  const shown = useMemo(
    () => settings.columns.flatMap((id) => available.find((column) => column.id === id) ?? []),
    [settings.columns, available],
  );
  const highlight = useMemo(
    () => (settings.highlight && settings.grouping.length
      ? highlightDifferences(
        tableGroups,
        comparedColumns(shown, settings.grouping, settings.compared),
        context,
        settings.studentsOnly ? isStudent : undefined,
      )
      : null),
    [settings.highlight, settings.studentsOnly, settings.grouping, settings.compared, tableGroups, shown, context],
  );
  const narrowed = Boolean(settings.search.trim()) || settings.filters.items.length > 0;
  const registrations = settings.includeCancelled ? "регистрации" : "активни регистрации";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-xl font-extrabold tracking-tight">Участници</h1>
        {options && !error && (
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {narrowed ? (
              <>
                <span className="font-semibold text-foreground">{options.data.length}</span> от {total} {registrations}
              </>
            ) : (
              <>
                <span className="font-semibold text-foreground">{total}</span> {registrations}
              </>
            )}
          </p>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {list && (
            <>
              <SearchBox value={settings.search} onCommit={(search) => save({ ...settings, search })} />
              <FilterEditor
                groups={list.groups}
                available={available}
                filter={settings.filters}
                onApply={(filters) => save({ ...settings, filters })}
              />
              <SortEditor
                groups={list.groups}
                available={available}
                sorting={settings.sorting}
                onChange={(sorting) => save({ ...settings, sorting })}
              />
              <GroupingEditor
                groups={list.groups}
                available={available}
                grouping={settings.grouping}
                groupOrder={settings.groupOrder}
                topPaths={tableGroups.map((group) => group.path)}
                onChange={(grouping) => save({ ...settings, grouping, collapsed: [] })}
                onOrder={(groupOrder) => save({ ...settings, groupOrder })}
                onCollapse={(collapsed) => save({ ...settings, collapsed })}
              />
              <HighlightPicker shown={shown} settings={settings} onChange={save} />
              <ColumnPicker groups={list.groups} available={available} settings={settings} onChange={save} />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!options || exporting}
                    className="gap-1.5 font-medium"
                  >
                    <Download className="size-4" />
                    {exporting ? "Изтегляне…" : "Изтегли"}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {(["csv", "xlsx"] as const).map((format) => (
                    <DropdownMenuItem
                      key={format}
                      onSelect={() =>
                        options && onExport(format, participantTableReport({
                          rows: options.data,
                          groups: tableGroups,
                          shown,
                          available,
                          context,
                        }))}
                    >
                      {format === "csv" ? "CSV (само редовете)" : "Excel (с групите и сборовете)"}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              {canIncludeCancelled(list.groups) && (
                <label className="flex h-8 items-center gap-2 rounded-md border px-3 text-sm font-medium">
                  <Checkbox
                    checked={settings.includeCancelled}
                    onCheckedChange={(checked) => save({ ...settings, includeCancelled: checked === true })}
                  />
                  Включи отказаните
                </label>
              )}
              <ViewPicker groups={list.groups} available={available} settings={settings} onChange={save} />
            </>
          )}
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="gap-1.5 font-medium">
            <Minimize2 className="size-4" />
            Затвори разширения изглед
          </Button>
        </div>
      </div>

      {list && (narrowed || settings.sorting.length > 0 || settings.grouping.length > 0) && (
        <ActiveConditions
          settings={settings}
          available={available}
          onChange={save}
        />
      )}

      {list && notices.length > 0 && dismissedNotices !== param && (
        <div
          role="status"
          className={cn(
            "flex items-start gap-3 rounded-lg border px-4 py-3 text-sm",
            notices.some((notice) => notice.tone === "warning")
              ? "border-amber-500/50 bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
              : "bg-muted/40",
          )}
        >
          {notices.some((notice) => notice.tone === "warning")
            ? <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            : <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />}
          <ul className="flex-1 space-y-1">
            {notices.map((notice) => <li key={notice.text}>{notice.text}</li>)}
          </ul>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 shrink-0"
            aria-label="Скрий съобщението"
            onClick={() => setDismissedNotices(param)}
          >
            <X className="size-4" />
          </Button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card">
        {error ? (
          <p role="alert" className="p-6 text-sm text-destructive">{error}</p>
        ) : loading || !options ? (
          <p className="p-6 text-sm text-muted-foreground">Зареждане…</p>
        ) : options.data.length === 0 ? (
          narrowed && total > 0 ? (
            <div role="status" className="flex flex-col items-start gap-3 p-6 text-sm">
              <p>Няма участници, които отговарят на търсенето и филтрите.</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => save({ ...settings, search: "", filters: emptyFilter() })}
              >
                Изчисти търсенето и филтрите
              </Button>
            </div>
          ) : (
            <p className="p-6 text-sm text-muted-foreground">
              {settings.includeCancelled ? "Няма регистрации за това събитие." : "Няма активни регистрации за това събитие."}
            </p>
          )
        ) : (
          <ParticipantGrid
            options={options}
            lines={lines}
            summary={summary!}
            highlight={highlight}
            settings={settings}
            context={context}
            onChange={save}
            onOpen={(id, opener) => {
              openerRef.current = opener;
              setOpenedId(id);
            }}
          />
        )}
      </div>

      <ParticipantDetailsSheet
        selected={openedId ? detailsFor(openedId) : null}
        onClose={() => setOpenedId(null)}
        returnFocusRef={openerRef}
        {...details}
      />
    </div>
  );
}

/** Search in the shown columns; written to the URL once typing pauses. */
function SearchBox({ value, onCommit }: { value: string; onCommit: (search: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [current, setCurrent] = useState(value);
  const [sent, setSent] = useState(value);
  if (value !== current) {
    setCurrent(value);
    // Back/Forward or reset replaced the search; a value this box sent itself
    // must not overwrite what was typed after it.
    if (value !== sent) setDraft(value);
  }
  const commit = useEffectEvent((search: string) => {
    setSent(search);
    onCommit(search);
  });
  useEffect(() => {
    if (draft === current) return;
    const timer = setTimeout(() => commit(draft), SEARCH_DELAY);
    return () => clearTimeout(timer);
  }, [draft, current]);

  return (
    <div className="relative">
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={draft}
        maxLength={MAX_SEARCH_LENGTH}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Търсене в показаните колони"
        aria-label="Търсене в показаните колони"
        className="h-8 w-64 pl-8"
      />
    </div>
  );
}

/** The search, the outermost filter conditions, the grouping levels and the sort criteria, each removable. */
function ActiveConditions({
  settings,
  available,
  onChange,
}: {
  settings: ExpandedTableSettings;
  available: ParticipantColumn[];
  onChange: (settings: ExpandedTableSettings) => void;
}) {
  const { filters } = settings;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" aria-label="Активни търсене и филтри" role="group">
      {settings.search.trim() && (
        <Chip label={`Търсене: „${settings.search.trim()}“`} onRemove={() => onChange({ ...settings, search: "" })} />
      )}
      {filters.items.length > 0 && (
        <span className="text-muted-foreground">
          {filters.join === "and" ? "Отговарят на всички условия:" : "Отговарят на поне едно условие:"}
        </span>
      )}
      {filters.items.map((item, index) => (
        <Chip
          key={index}
          label={describeFilterNode(item, available)}
          onRemove={() =>
            onChange({ ...settings, filters: { ...filters, items: filters.items.filter((_, other) => other !== index) } })}
        />
      ))}
      {settings.grouping.length > 0 && <span className="text-muted-foreground">Групирани по:</span>}
      {settings.grouping.map((id, index) => (
        <Chip
          key={id}
          label={`${index + 1}. ${available.find((column) => column.id === id)?.label ?? id}${
            settings.groupOrder[id] ? ` (${GROUP_ORDER_LABELS[settings.groupOrder[id]]})` : ""}`}
          onRemove={() =>
            onChange({ ...settings, grouping: settings.grouping.filter((_, other) => other !== index), collapsed: [] })}
        />
      ))}
      {settings.sorting.length > 0 && <span className="text-muted-foreground">Подредени по:</span>}
      {settings.sorting.map((criterion, index) => (
        <Chip
          key={criterion.id}
          label={`${index + 1}. ${describeCriterion(criterion, available)}`}
          onRemove={() => onChange({ ...settings, sorting: settings.sorting.filter((_, other) => other !== index) })}
        />
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 px-2"
        onClick={() => onChange({ ...settings, search: "", filters: emptyFilter(), sorting: [], grouping: [], collapsed: [] })}
      >
        Изчисти всички
      </Button>
    </div>
  );
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full border bg-muted/50 py-0.5 pr-1 pl-3">
      <span className="truncate" title={label}>{label}</span>
      <button
        type="button"
        aria-label={`Премахни ${label}`}
        onClick={onRemove}
        className="rounded-full p-0.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="size-3.5" />
      </button>
    </span>
  );
}

function describeCriterion(criterion: SortCriterion, available: ParticipantColumn[]): string {
  const column = available.find((candidate) => candidate.id === criterion.id);
  return column ? `${column.label} (${DIRECTION_LABELS[column.type][criterion.desc ? 1 : 0]})` : criterion.id;
}

/** Choose any of `columns`, listed under the viewer's field groups. */
function FieldSelect({
  value,
  columns,
  groups,
  onChange,
  label = "Поле",
  className,
}: {
  value: string;
  columns: ParticipantColumn[];
  groups: readonly FieldGroup[];
  onChange: (column: ParticipantColumn) => void;
  label?: string;
  className?: string;
}) {
  const headings = (Object.keys(FIELD_GROUP_LABELS) as FieldGroup[])
    .filter((group) => columns.some((column) => fieldGroupOf(column, groups) === group));
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(columns.find((column) => column.id === event.target.value)!)}
      className={cn(SELECT_CLASS, "max-w-56", className)}
    >
      {headings.map((group) => (
        <optgroup key={group} label={FIELD_GROUP_LABELS[group]}>
          {columns.filter((column) => fieldGroupOf(column, groups) === group).map((column) => (
            <option key={column.id} value={column.id}>{column.label}</option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

/** Sort criteria in priority order; each change applies at once. */
function SortEditor({
  groups,
  available,
  sorting,
  onChange,
}: {
  groups: readonly FieldGroup[];
  available: ParticipantColumn[];
  sorting: SortCriterion[];
  onChange: (sorting: SortCriterion[]) => void;
}) {
  const byId = new Map(available.map((column) => [column.id, column]));
  const unused = available.filter((column) => !sorting.some((criterion) => criterion.id === column.id));
  const replace = (index: number, criterion: SortCriterion) =>
    onChange(sorting.map((other, at) => (at === index ? criterion : other)));
  const move = (index: number, offset: number) => {
    const next = [...sorting];
    next.splice(index + offset, 0, ...next.splice(index, 1));
    onChange(next);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-1.5 font-medium">
          <ArrowUpDown className="size-4" />
          Подреждане
          {sorting.length > 0 && (
            <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{sorting.length}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex max-h-[75vh] w-[min(36rem,calc(100vw-2rem))] flex-col gap-3 overflow-y-auto">
        {sorting.length === 0 ? (
          <p className="text-sm text-muted-foreground">Участниците са в реда на списъка. Добавете поле, по което да се подредят.</p>
        ) : (
          <ol className="space-y-2" aria-label="Подреждане по приоритет">
            {sorting.map((criterion, index) => {
              const column = byId.get(criterion.id)!;
              const [ascending, descending] = DIRECTION_LABELS[column.type];
              return (
                <li
                  key={criterion.id}
                  className="grid grid-cols-[1.25rem_minmax(0,1fr)_minmax(0,max-content)_auto] items-center gap-2"
                >
                  <span className="text-right text-xs font-semibold text-muted-foreground">{index + 1}.</span>
                  <FieldSelect
                    value={criterion.id}
                    columns={available.filter((other) => other.id === criterion.id || unused.includes(other))}
                    groups={groups}
                    onChange={(next) => replace(index, { id: next.id, desc: false })}
                    className="w-full max-w-none"
                  />
                  <select
                    aria-label={`Посока за ${column.label}`}
                    value={criterion.desc ? "desc" : "asc"}
                    onChange={(event) => replace(index, { ...criterion, desc: event.target.value === "desc" })}
                    className={cn(SELECT_CLASS, "w-full")}
                  >
                    <option value="asc">{ascending}</option>
                    <option value="desc">{descending}</option>
                  </select>
                  <span className="flex">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={`По-висок приоритет за ${column.label}`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={`По-нисък приоритет за ${column.label}`}
                      disabled={index === sorting.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={`Премахни подреждането по ${column.label}`}
                      onClick={() => onChange(sorting.filter((_, at) => at !== index))}
                    >
                      <X className="size-4" />
                    </Button>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 px-2"
            disabled={unused.length === 0}
            onClick={() => onChange([...sorting, { id: unused[0]!.id, desc: false }])}
          >
            <Plus className="size-3.5" />
            Добави поле
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Празните стойности са накрая и в двете посоки.</p>
      </PopoverContent>
    </Popover>
  );
}

/** Table grouping levels, outermost first; each change applies at once and expands every group. */
function GroupingEditor({
  groups,
  available,
  grouping,
  groupOrder,
  topPaths,
  onChange,
  onOrder,
  onCollapse,
}: {
  groups: readonly FieldGroup[];
  available: ParticipantColumn[];
  grouping: string[];
  groupOrder: Record<string, GroupOrder>;
  /** The outermost groups the table lists now. */
  topPaths: GroupPath[];
  onChange: (grouping: string[]) => void;
  onOrder: (groupOrder: Record<string, GroupOrder>) => void;
  onCollapse: (collapsed: GroupPath[]) => void;
}) {
  const groupable = available.filter((column) => column.groupable);
  const unused = groupable.filter((column) => !grouping.includes(column.id));
  const byId = new Map(available.map((column) => [column.id, column]));
  const move = (index: number, offset: number) => {
    const next = [...grouping];
    next.splice(index + offset, 0, ...next.splice(index, 1));
    onChange(next);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-1.5 font-medium">
          <ListTree className="size-4" />
          Групиране
          {grouping.length > 0 && (
            <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{grouping.length}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex max-h-[75vh] w-[min(40rem,calc(100vw-2rem))] flex-col gap-3 overflow-y-auto">
        <p className="text-xs text-muted-foreground">
          Групирането само подрежда редовете за преглед. То не създава и не променя групи на участници или пътуващи групи.
        </p>
        {grouping.length === 0 ? (
          <p className="text-sm text-muted-foreground">Участниците не са групирани.</p>
        ) : (
          <ol className="space-y-2" aria-label="Нива на групиране">
            {grouping.map((id, index) => {
              const column = byId.get(id)!;
              return (
                <li key={id} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto_auto] items-center gap-2">
                  <span className="text-right text-xs font-semibold text-muted-foreground">{index + 1}.</span>
                  <FieldSelect
                    label={`Ниво ${index + 1} на групиране`}
                    value={id}
                    columns={groupable.filter((other) => other.id === id || unused.includes(other))}
                    groups={groups}
                    onChange={(next) => onChange(grouping.map((other, at) => (at === index ? next.id : other)))}
                    className="w-full max-w-none"
                  />
                  <select
                    aria-label={`Ред на групите по ${column.label}`}
                    value={groupOrder[id] ?? ""}
                    onChange={(event) => {
                      const { [id]: _, ...rest } = groupOrder;
                      const order = event.target.value as GroupOrder | "";
                      onOrder(order ? { ...rest, [id]: order } : rest);
                    }}
                    className={SELECT_CLASS}
                  >
                    <option value="">по стойност</option>
                    {(Object.keys(GROUP_ORDER_LABELS) as GroupOrder[]).map((order) => (
                      <option key={order} value={order}>{GROUP_ORDER_LABELS[order]}</option>
                    ))}
                  </select>
                  <span className="flex">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={`По-външно ниво за ${column.label}`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={`По-вътрешно ниво за ${column.label}`}
                      disabled={index === grouping.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={`Премахни групирането по ${column.label}`}
                      onClick={() => onChange(grouping.filter((_, at) => at !== index))}
                    >
                      <X className="size-4" />
                    </Button>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 px-2"
            disabled={unused.length === 0 || grouping.length >= MAX_GROUPING_LEVELS}
            onClick={() => onChange([...grouping, unused[0]!.id])}
          >
            <Plus className="size-3.5" />
            Добави ниво
          </Button>
          {grouping.length > 0 && (
            <>
              <Button type="button" variant="ghost" size="sm" className="ml-auto h-7 px-2" onClick={() => onCollapse(topPaths)}>
                Свий всички
              </Button>
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={() => onCollapse([])}>
                Разгъни всички
              </Button>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Builds the filter expression on a draft; closing the editor applies it.
 * Conditions still missing a value are left out of what is applied.
 */
function FilterEditor({
  groups,
  available,
  filter,
  onApply,
}: {
  groups: readonly FieldGroup[];
  available: ParticipantColumn[];
  filter: FilterGroup;
  onApply: (filter: FilterGroup) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(filter);
  const count = countConditions(filter);
  const apply = () => {
    const pruned = pruneFilter(draft, available);
    if (JSON.stringify(pruned) !== JSON.stringify(filter)) onApply(pruned);
  };
  const onOpenChange = (next: boolean) => {
    if (next) setDraft(filter.items.length ? filter : { ...filter, items: [defaultCondition(available[0]!)] });
    else apply();
    setOpen(next);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-1.5 font-medium">
          <Filter className="size-4" />
          Филтри
          {count > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{count}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex max-h-[75vh] w-[min(44rem,calc(100vw-2rem))] flex-col gap-3 overflow-y-auto">
        <p className="text-xs text-muted-foreground">
          Условията могат да се отнасят и за полета, които не са показани в таблицата.
        </p>
        <FilterGroupEditor group={draft} depth={1} groups={groups} available={available} onChange={setDraft} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(emptyFilter())}>
            Изчисти условията
          </Button>
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            Приложи
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function FilterGroupEditor({
  group,
  depth,
  groups,
  available,
  onChange,
  onRemove,
}: {
  group: FilterGroup;
  depth: number;
  groups: readonly FieldGroup[];
  available: ParticipantColumn[];
  onChange: (group: FilterGroup) => void;
  onRemove?: () => void;
}) {
  const setItem = (index: number, item: FilterNode) =>
    onChange({ ...group, items: group.items.map((other, at) => (at === index ? item : other)) });
  const removeItem = (index: number) => onChange({ ...group, items: group.items.filter((_, at) => at !== index) });

  return (
    <div role="group" aria-label={depth === 1 ? "Условия" : "Група условия"} className={cn("space-y-2", depth > 1 && "rounded-md border bg-muted/30 p-2")}>
      <div className="flex items-center gap-2">
        <select
          aria-label="Как се съчетават условията"
          value={group.join}
          onChange={(event) => onChange({ ...group, join: event.target.value as FilterGroup["join"] })}
          className={SELECT_CLASS}
        >
          <option value="and">Всички условия (И)</option>
          <option value="or">Поне едно условие (ИЛИ)</option>
        </select>
        {onRemove && (
          <Button type="button" variant="ghost" size="sm" className="ml-auto h-7 gap-1 px-2" onClick={onRemove}>
            <X className="size-3.5" />
            Премахни групата
          </Button>
        )}
      </div>
      {group.items.length === 0 && <p className="text-sm text-muted-foreground">Няма условия.</p>}
      {group.items.map((item, index) =>
        isFilterGroup(item) ? (
          <FilterGroupEditor
            key={index}
            group={item}
            depth={depth + 1}
            groups={groups}
            available={available}
            onChange={(next) => setItem(index, next)}
            onRemove={() => removeItem(index)}
          />
        ) : (
          <ConditionEditor
            key={index}
            condition={item}
            groups={groups}
            available={available}
            onChange={(next) => setItem(index, next)}
            onRemove={() => removeItem(index)}
          />
        ),
      )}
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2"
          onClick={() => onChange({ ...group, items: [...group.items, defaultCondition(available[0]!)] })}
        >
          <Plus className="size-3.5" />
          Условие
        </Button>
        {depth < MAX_FILTER_DEPTH && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 px-2"
            onClick={() => onChange({
              ...group,
              items: [...group.items, { join: group.join === "and" ? "or" : "and", items: [defaultCondition(available[0]!)] }],
            })}
          >
            <Plus className="size-3.5" />
            Група
          </Button>
        )}
      </div>
    </div>
  );
}

function ConditionEditor({
  condition,
  groups,
  available,
  onChange,
  onRemove,
}: {
  condition: FilterCondition;
  groups: readonly FieldGroup[];
  available: ParticipantColumn[];
  onChange: (condition: FilterCondition) => void;
  onRemove: () => void;
}) {
  const column = available.find((candidate) => candidate.id === condition.field) ?? available[0]!;
  const setOperator = (op: FilterOperator) => {
    const keepsText = column.type === "text" && typeof condition.value === "string" && (op === "contains" || op === "equals");
    onChange({ field: column.id, op, ...(keepsText ? { value: condition.value } : op === "anyOf" ? { value: [] } : {}) });
  };

  return (
    <div className="flex flex-wrap items-start gap-2">
      <FieldSelect value={column.id} columns={available} groups={groups} onChange={(next) => onChange(defaultCondition(next))} />
      <select
        aria-label="Условие"
        value={condition.op}
        onChange={(event) => setOperator(event.target.value as FilterOperator)}
        className={SELECT_CLASS}
      >
        {COLUMN_OPERATORS[column.type].map((op) => <option key={op} value={op}>{OPERATOR_LABELS[op]}</option>)}
      </select>
      <ConditionValue condition={condition} column={column} onChange={onChange} />
      {!isCompleteCondition(condition, column) && (
        <span className="self-center text-xs text-muted-foreground">Попълнете стойност</span>
      )}
      <Button type="button" variant="ghost" size="icon" className="ml-auto size-8" aria-label="Премахни условието" onClick={onRemove}>
        <X className="size-4" />
      </Button>
    </div>
  );
}

function ConditionValue({
  condition,
  column,
  onChange,
}: {
  condition: FilterCondition;
  column: ParticipantColumn;
  onChange: (condition: FilterCondition) => void;
}) {
  const id = useId();
  const set = (value: FilterCondition["value"]) => onChange({ ...condition, ...(value === undefined ? { value: undefined } : { value }) });
  const numberOrUndefined = (text: string) => (text === "" || !Number.isFinite(Number(text)) ? undefined : Number(text));

  switch (condition.op) {
    case "contains":
    case "equals":
      return column.type === "number" ? (
        <Input
          type="number"
          aria-label="Стойност"
          value={typeof condition.value === "number" ? condition.value : ""}
          onChange={(event) => set(numberOrUndefined(event.target.value))}
          className="h-8 w-28"
        />
      ) : (
        <Input
          aria-label="Стойност"
          value={typeof condition.value === "string" ? condition.value : ""}
          onChange={(event) => set(event.target.value)}
          className="h-8 w-48"
        />
      );
    case "between": {
      const range = (condition.value ?? {}) as FilterRange;
      const setBound = (side: keyof FilterRange, bound: number | string | undefined) => {
        const next = { ...range, [side]: bound };
        if (bound === undefined) delete next[side];
        set(next.from === undefined && next.to === undefined ? undefined : next);
      };
      const type = column.type === "number" ? "number" : "date";
      const read = (text: string) => (type === "number" ? numberOrUndefined(text) : text || undefined);
      return (
        <span className="flex items-center gap-1.5 text-sm">
          от
          <Input
            type={type}
            aria-label="От"
            value={range.from ?? ""}
            onChange={(event) => setBound("from", read(event.target.value))}
            className={cn("h-8", type === "number" ? "w-24" : "w-40")}
          />
          до
          <Input
            type={type}
            aria-label="До"
            value={range.to ?? ""}
            onChange={(event) => setBound("to", read(event.target.value))}
            className={cn("h-8", type === "number" ? "w-24" : "w-40")}
          />
        </span>
      );
    }
    case "anyOf": {
      const chosen = Array.isArray(condition.value) ? condition.value : [];
      return (
        <fieldset className="flex max-w-md flex-wrap gap-x-3 gap-y-1">
          <legend className="sr-only">Стойности</legend>
          {Object.entries(column.options ?? {}).map(([option, label]) => (
            <label key={option} htmlFor={`${id}-${option}`} className="flex items-center gap-1.5 text-sm">
              <Checkbox
                id={`${id}-${option}`}
                checked={chosen.includes(option)}
                onCheckedChange={(checked) =>
                  set(checked === true ? [...chosen, option] : chosen.filter((other) => other !== option))}
              />
              {label}
            </label>
          ))}
        </fieldset>
      );
    }
    default:
      return null;
  }
}

/**
 * „Оцвети различните“: on or off, and the shown columns it compares. Only a
 * grouped table can be highlighted; the grouping fields are never compared.
 */
function HighlightPicker({
  shown,
  settings,
  onChange,
}: {
  shown: ParticipantColumn[];
  settings: ExpandedTableSettings;
  onChange: (settings: ExpandedTableSettings) => void;
}) {
  const grouped = settings.grouping.length > 0;
  const on = grouped && settings.highlight;
  const button = (
    <Button type="button" variant="outline" size="sm" disabled={!grouped} className="gap-1.5 font-medium">
      <Palette className="size-4" />
      Оцвети различните
      {on && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">вкл.</span>}
    </Button>
  );
  if (!grouped) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          {/* A disabled button gets no pointer events; the wrapper shows why. */}
          <span tabIndex={0} className="inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {button}
          </span>
        </TooltipTrigger>
        <TooltipContent>Първо задайте групиране</TooltipContent>
      </Tooltip>
    );
  }
  const candidates = shown.filter((column) => !settings.grouping.includes(column.id));
  const compared = new Set(comparedColumns(shown, settings.grouping, settings.compared).map((column) => column.id));
  return (
    <Popover>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      <PopoverContent align="end" className="flex max-h-[75vh] w-[min(22rem,calc(100vw-2rem))] flex-col gap-3 overflow-y-auto">
        <label className="flex items-center gap-2 text-sm font-medium">
          <Checkbox checked={settings.highlight} onCheckedChange={(checked) => onChange({ ...settings, highlight: checked === true })} />
          Оцвети различните
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={settings.studentsOnly}
            onCheckedChange={(checked) => onChange({ ...settings, studentsOnly: checked === true })}
          />
          Оцвети само учениците
        </label>
        <p className="text-xs text-muted-foreground">
          Сравнява участниците във всяка група по отметнатите колони. Най-честите стойности са в зелено, а всяка друга — в свой цвят.
        </p>
        <fieldset className="space-y-1.5">
          <legend className="mb-1.5 text-xs font-semibold text-muted-foreground">Сравнявай по</legend>
          {candidates.length === 0 && <p className="text-sm text-muted-foreground">Няма показани колони извън групирането.</p>}
          {candidates.map((column) => (
            <label key={column.id} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={compared.has(column.id)}
                onCheckedChange={(checked) =>
                  onChange({ ...settings, compared: { ...settings.compared, [column.id]: checked === true } })}
              />
              {column.label}
            </label>
          ))}
        </fieldset>
      </PopoverContent>
    </Popover>
  );
}

/** The default view and the prepared ones; the current one is marked. */
function ViewPicker({
  groups,
  available,
  settings,
  onChange,
}: {
  groups: readonly FieldGroup[];
  available: ParticipantColumn[];
  settings: ExpandedTableSettings;
  onChange: (settings: ExpandedTableSettings) => void;
}) {
  const views = availableViews(available);
  const current = isDefaultSettings(settings, available)
    ? DEFAULT_VIEW
    : currentView(settings, available, groups)?.id ?? "";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-1.5 font-medium">
          <LayoutList className="size-4" />
          Изгледи
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={current}
          onValueChange={(id) => {
            const view = views.find((candidate) => candidate.id === id);
            onChange(view ? viewSettings(view, settings, available, groups) : defaultSettings(available));
          }}
        >
          <DropdownMenuRadioItem value={DEFAULT_VIEW}>По подразбиране</DropdownMenuRadioItem>
          {views.map((view) => (
            <DropdownMenuRadioItem key={view.id} value={view.id}>{view.label}</DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ParticipantGrid({
  options,
  lines,
  summary,
  highlight,
  settings,
  context,
  onChange,
  onOpen,
}: {
  options: ReturnType<typeof expandedTableOptions>;
  /** Group headings and participant rows, in table order. */
  lines: DisplayLine[];
  /** The listed participants' count and sums. */
  summary: GroupSummary;
  /** „Оцвети различните“, when on. */
  highlight: TableHighlight | null;
  settings: ExpandedTableSettings;
  context: ParticipantColumnContext;
  onChange: (settings: ExpandedTableSettings) => void;
  onOpen: (id: string, opener: HTMLButtonElement) => void;
}) {
  const table = useReactTable({
    ...options,
    onColumnSizingChange: (updater: Updater<Record<string, number>>) =>
      onChange(setColumnWidths(settings, typeof updater === "function" ? updater(settings.widths) : updater)),
  });
  // Each participant row's cells, line by line, and the height the tallest needs.
  const cells = useMemo(() => {
    const shown = settings.columns.flatMap((id) => options.columns.find((column) => column.id === id)?.meta?.participantColumn ?? []);
    return lines.map((line) =>
      line.kind === "row"
        ? new Map(shown.map((column) => [column.id, {
          aside: cellAside(column, line.row, context),
          lines: cellLines(column, line.row, context),
        }]))
        : null,
    );
  }, [lines, settings.columns, options.columns, context]);
  const heights = useMemo(
    () => cells.map((row) => (row ? Math.max(1, ...[...row.values()].map((cell) => cell.lines.length)) : 1) * LINE_HEIGHT + ROW_HEIGHT - LINE_HEIGHT),
    [cells],
  );
  const scrollElement = useRef<HTMLDivElement | null>(null);
  const virtualizer = useVirtualizer({
    count: lines.length,
    getScrollElement: () => scrollElement.current,
    getItemKey: (index) => {
      const line = lines[index];
      return !line ? index : line.kind === "group" ? `group:${groupKey(line.group.path)}` : line.row.id;
    },
    estimateSize: (index) => heights[index] ?? ROW_HEIGHT,
    overscan: 12,
  });
  useEffect(() => virtualizer.measure(), [virtualizer, heights]);
  const starts = useMemo(() => {
    let top = 0;
    return heights.map((height) => (top += height) - height);
  }, [heights]);
  // Followed on every scroll: the virtualizer re-renders only when its rendered range changes.
  const [scrollTop, setScrollTop] = useState(0);
  const pinned = useMemo(() => {
    const at = settings.grouping.length ? pinnedGroupLines(lines, starts, scrollTop, ROW_HEIGHT) : [];
    const pushes = pinnedPushes(lines, starts, scrollTop, ROW_HEIGHT, at);
    return at.map((index, slot) => ({ index, push: pushes[slot]! }));
  }, [settings.grouping.length, lines, starts, scrollTop]);
  const columns = table.getVisibleLeafColumns();
  const gridTemplateColumns = `${columns.map((column) => `${column.getSize()}px`).join(" ")} minmax(0, 1fr)`;
  const resizing = table.getState().columnSizingInfo;
  const summable = columns.flatMap((column) => {
    const participantColumn = column.columnDef.meta!.participantColumn!;
    return participantColumn.summable ? [participantColumn] : [];
  });
  const firstSummable = columns.findIndex((column) => column.columnDef.meta!.participantColumn!.summable);
  const showTotals = settings.grouping.length > 0 || summable.length > 0;
  /** Summary lines: a label up to the first summable column, then its „Да“ counts under their columns. */
  const summaryCells = (label: ReactNode, sums: Record<string, number>, indent = 0) => {
    const span = firstSummable > 0 ? firstSummable : columns.length + 1;
    return (
      <>
        <div role="cell" className="flex min-w-0 items-center gap-1.5 pr-3" style={{ gridColumn: `1 / span ${span}`, paddingLeft: 8 + indent }}>
          {label}
          {firstSummable === 0 && summable.map((column) => (
            <span key={column.id} className="shrink-0 text-muted-foreground">· {column.label}: {sums[column.id]}</span>
          ))}
        </div>
        {firstSummable > 0 && columns.slice(firstSummable).map((column) => {
          const participantColumn = column.columnDef.meta!.participantColumn!;
          return (
            <div key={column.id} role="cell" className="truncate px-3 tabular-nums" title={participantColumn.summable ? `${participantColumn.label}: „Да“ при ${sums[column.id]}` : undefined}>
              {participantColumn.summable ? `Да: ${sums[column.id]}` : null}
            </div>
          );
        })}
      </>
    );
  };

  /** How many of a heading's rows differ, when highlighting; -1 when not. */
  const differing = (line: Extract<DisplayLine, { kind: "group" }>) =>
    highlight?.differing.get(groupKey(line.group.path)) ?? -1;

  /** A group heading's cells: the collapse toggle, label and count, then its sums. */
  const groupHeading = (line: Extract<DisplayLine, { kind: "group" }>, focusable = true) => {
    const { group, collapsed } = line;
    const label = headingLabel(line);
    return summaryCells(
      <>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7 shrink-0"
          tabIndex={focusable ? undefined : -1}
          aria-label={`${collapsed ? "Разгъни" : "Свий"} групата ${label}`}
          aria-expanded={!collapsed}
          onClick={() => onChange({ ...settings, collapsed: toggleHeading(settings.collapsed, line) })}
        >
          {collapsed ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}
        </Button>
        <span className="truncate" title={label}>{label}</span>
        <span className="shrink-0 font-normal text-muted-foreground">· {participantCount(group.count)}</span>
        {differing(line) > 0 && (
          <span className="shrink-0 font-semibold text-amber-700 dark:text-amber-400">· {differing(line)} с разлики</span>
        )}
      </>,
      group.sums,
      headingDepth(line) * 20,
    );
  };

  return (
    <div
      ref={scrollElement}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      tabIndex={0}
      role="region"
      aria-label="Таблица с участници"
      className="min-h-0 flex-1 overflow-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <div
        role="table"
        aria-label="Участници"
        aria-rowcount={lines.length + (showTotals ? 2 : 1)}
        aria-colcount={columns.length}
        className="text-sm"
        style={{ minWidth: table.getTotalSize() }}
      >
        <div className="sticky top-0 z-10">
        <div
          role="row"
          aria-rowindex={1}
          className="relative z-10 grid border-b bg-muted"
          style={{ gridTemplateColumns }}
        >
          {table.getHeaderGroups()[0]?.headers.map((header, index) => {
            const label = header.column.columnDef.meta?.participantColumn?.label ?? header.id;
            const priority = settings.sorting.findIndex((criterion) => criterion.id === header.id);
            const sorted = settings.sorting[priority];
            return (
              <div
                key={header.id}
                role="columnheader"
                aria-colindex={index + 1}
                aria-sort={priority === 0 ? (sorted!.desc ? "descending" : "ascending") : undefined}
                className="relative flex text-left text-xs font-semibold text-muted-foreground"
              >
                <button
                  type="button"
                  onClick={(event) =>
                    onChange({ ...settings, sorting: toggleSort(settings.sorting, header.id, event.shiftKey) })}
                  title={!sorted
                    ? `Подреди по „${label}“ (със Shift — добави към подреждането)`
                    : !sorted.desc
                      ? `Подреди по „${label}“ в обратен ред`
                      : `Премахни подреждането по „${label}“`}
                  className="flex min-w-0 flex-1 items-center gap-1 py-2 pl-3 pr-4 text-left hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className="min-w-0 truncate">{flexRender(header.column.columnDef.header, header.getContext())}</span>
                  {sorted && (
                    <span className="flex shrink-0 items-center text-foreground">
                      {sorted.desc ? <ArrowDown aria-hidden="true" className="size-3.5" /> : <ArrowUp aria-hidden="true" className="size-3.5" />}
                      {settings.sorting.length > 1 && (
                        <span className="text-[10px]">
                          {priority + 1}
                          <span className="sr-only"> по приоритет</span>
                        </span>
                      )}
                    </span>
                  )}
                </button>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label={`Ширина на колона ${label}`}
                  aria-valuenow={header.getSize()}
                  aria-valuemin={header.column.columnDef.minSize}
                  aria-valuemax={header.column.columnDef.maxSize}
                  tabIndex={0}
                  onMouseDown={header.getResizeHandler()}
                  onTouchStart={header.getResizeHandler()}
                  onDoubleClick={() => onChange(setColumnWidths(settings, Object.fromEntries(
                    Object.entries(settings.widths).filter(([id]) => id !== header.id),
                  )))}
                  onKeyDown={(event) => {
                    const step = event.key === "ArrowRight" ? RESIZE_STEP : event.key === "ArrowLeft" ? -RESIZE_STEP : 0;
                    if (!step) return;
                    event.preventDefault();
                    onChange(setColumnWidths(settings, { ...settings.widths, [header.id]: header.getSize() + step }));
                  }}
                  className={cn(
                    "group/resize absolute inset-y-0 right-0 flex w-2 cursor-col-resize touch-none select-none justify-end focus-visible:outline-none",
                    header.column.getIsResizing() && "bg-primary/20",
                  )}
                  style={header.column.getIsResizing() ? { transform: `translateX(${resizing.deltaOffset ?? 0}px)` } : undefined}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "my-1 w-0.5 rounded-full bg-muted-foreground/50 transition-[width,background-color] group-hover/resize:w-1 group-hover/resize:bg-primary group-focus-visible/resize:w-1 group-focus-visible/resize:bg-primary",
                      header.column.getIsResizing() && "w-1 bg-primary",
                    )}
                  />
                </div>
              </div>
            );
          })}
        </div>
        {/*
          The headings of the groups being scrolled through, kept under the header, each pushed
          up by the next heading as it arrives (outer headings above inner ones, the header above
          all); the rows themselves carry them for assistive tech.
        */}
        <div aria-hidden="true" className="absolute inset-x-0 top-full">
          {pinned.map(({ index, push }, slot) => {
            const line = lines[index];
            return line?.kind === "group" ? (
              <div
                key={`pinned:${groupKey(line.group.path)}`}
                className={cn(
                  "absolute inset-x-0 grid items-center border-b font-medium shadow-sm",
                  differing(line) === 0 ? COMMON_TONE : "bg-muted",
                )}
                style={{
                  height: ROW_HEIGHT,
                  top: slot * ROW_HEIGHT,
                  transform: `translateY(${push}px)`,
                  zIndex: pinned.length - slot,
                  gridTemplateColumns,
                }}
                data-ph-mask
              >
                {groupHeading(line, false)}
              </div>
            ) : null;
          })}
        </div>
        </div>
        <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => {
            const line = lines[item.index]!;
            if (line.kind === "group") {
              return (
                <div
                  key={`group:${groupKey(line.group.path)}`}
                  role="row"
                  aria-rowindex={item.index + 2}
                  aria-level={headingDepth(line) + 1}
                  aria-expanded={!line.collapsed}
                  className={cn(
                    "absolute left-0 grid w-full items-center border-b font-medium",
                    differing(line) === 0 ? COMMON_TONE : "bg-muted/50",
                  )}
                  style={{ height: ROW_HEIGHT, transform: `translateY(${item.start}px)`, gridTemplateColumns }}
                  data-ph-mask
                >
                  {groupHeading(line)}
                </div>
              );
            }
            const row = table.getRow(line.row.id);
            const tone = highlight?.rows.get(row.id);
            return (
              <div
                key={row.id}
                role="row"
                aria-rowindex={item.index + 2}
                className={cn(
                  "absolute left-0 grid w-full items-center border-b",
                  tone ? ROW_TONES[tone.tone] : "hover:bg-accent/50",
                )}
                style={{ height: item.size, transform: `translateY(${item.start}px)`, gridTemplateColumns }}
                data-ph-mask
              >
                {row.getVisibleCells().map((cell, index) => {
                  const column = cell.column.columnDef.meta!.participantColumn!;
                  const content = cells[item.index]?.get(column.id);
                  const aside = content?.aside ?? null;
                  const [text = "—", ...more] = content?.lines
                    ?? [formatColumnValue(column, cell.getValue<ReturnType<ParticipantColumn["value"]>>())];
                  const stacked = more.length ? (
                    <>
                      <span className="block truncate">{text}</span>
                      {more.map((extra, at) => (
                        <span key={at} className="block truncate text-muted-foreground">{extra}</span>
                      ))}
                    </>
                  ) : text;
                  return (
                    <div
                      key={cell.id}
                      role="cell"
                      aria-colindex={index + 1}
                      title={[aside, text, ...more].filter(Boolean).join("\n")}
                      className={cn(
                        "flex min-w-0 items-center self-stretch px-3",
                        tone?.differing.has(column.id) && CELL_TONES[tone.tone],
                      )}
                    >
                      <div className={cn("min-w-0 truncate", aside && "flex items-center gap-3")}>
                        {column.id === "name" ? (
                          <button
                            type="button"
                            aria-label={`Отвори детайлите за ${text}`}
                            className="max-w-full truncate rounded-sm text-left font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={(event) => onOpen(row.id, event.currentTarget)}
                          >
                            {text}
                          </button>
                        ) : aside ? (
                          <>
                            <span className="shrink-0">{aside}</span>
                            <span className="min-w-0 truncate">{stacked}</span>
                          </>
                        ) : stacked}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        {showTotals && (
          <div
            role="row"
            aria-rowindex={lines.length + 2}
            className="sticky bottom-0 z-10 grid h-10 items-center border-t bg-muted font-semibold"
            style={{ gridTemplateColumns }}
          >
            {summaryCells(<span className="truncate">Общо: {participantCount(summary.count)}</span>, summary.sums)}
          </div>
        )}
      </div>
    </div>
  );
}

/** Choose and order the shown columns; the other available fields are listed by field group. */
function ColumnPicker({
  groups,
  available,
  settings,
  onChange,
}: {
  /** The field groups the viewer's list carries. */
  groups: readonly FieldGroup[];
  available: ParticipantColumn[];
  settings: ExpandedTableSettings;
  onChange: (settings: ExpandedTableSettings) => void;
}) {
  const byId = new Map(available.map((column) => [column.id, column]));
  const hidden = available.filter((column) => !settings.columns.includes(column.id));
  const headings = (Object.keys(FIELD_GROUP_LABELS) as FieldGroup[])
    .filter((group) => hidden.some((column) => fieldGroupOf(column, groups) === group));

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-1.5 font-medium">
          <Columns3 className="size-4" />
          Колони
          <span className="rounded-full bg-muted px-1.5 text-xs">{settings.columns.length} от {available.length}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[70vh] w-80 overflow-y-auto p-0">
        <section aria-labelledby="shown-columns" className="border-b p-3">
          <h2 id="shown-columns" className="mb-2 text-xs font-semibold text-muted-foreground">Показани колони</h2>
          <ol className="space-y-1">
            {settings.columns.map((id, index) => {
              const column = byId.get(id)!;
              return (
                <li key={id} className="flex items-center gap-2">
                  <Checkbox
                    id={`column-${id}`}
                    checked
                    disabled={settings.columns.length === 1}
                    onCheckedChange={() => onChange(setColumnShown(settings, id, false))}
                  />
                  <label htmlFor={`column-${id}`} title={column.label} className="line-clamp-2 min-w-0 flex-1 break-words text-sm leading-snug">{column.label}</label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={`Премести ${column.label} нагоре`}
                    disabled={index === 0}
                    onClick={() => onChange(moveColumn(settings, id, -1))}
                  >
                    <ArrowUp className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={`Премести ${column.label} надолу`}
                    disabled={index === settings.columns.length - 1}
                    onClick={() => onChange(moveColumn(settings, id, 1))}
                  >
                    <ArrowDown className="size-3.5" />
                  </Button>
                </li>
              );
            })}
          </ol>
        </section>
        {headings.map((group) => (
          <section key={group} aria-labelledby={`columns-${group}`} className="border-b p-3 last:border-b-0">
            <h2 id={`columns-${group}`} className="mb-2 text-xs font-semibold text-muted-foreground">
              {FIELD_GROUP_LABELS[group]}
            </h2>
            <ul className="space-y-1">
              {hidden.filter((column) => fieldGroupOf(column, groups) === group).map((column) => (
                <li key={column.id} className="flex items-center gap-2">
                  <Checkbox
                    id={`column-${column.id}`}
                    checked={false}
                    onCheckedChange={() => onChange(setColumnShown(settings, column.id, true))}
                  />
                  <label htmlFor={`column-${column.id}`} title={column.label} className="line-clamp-2 min-w-0 flex-1 break-words text-sm leading-snug">{column.label}</label>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </PopoverContent>
    </Popover>
  );
}
