import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { flexRender, useReactTable, type Updater } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Columns3,
  Filter,
  Info,
  Minimize2,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { isCancelledRegistrationStatus, type FieldGroup, type ParticipantListDto } from "@/core/entities";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { Input } from "@/ui/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/components/ui/popover";
import { useSidebar } from "@/ui/components/ui/sidebar-context";
import {
  canIncludeCancelled,
  defaultSettings,
  expandedTableConfig,
  expandedTableOptions,
  isDefaultSettings,
  moveColumn,
  readExpandedTable,
  setColumnShown,
  setColumnWidths,
  type ExpandedTableConfig,
  type ExpandedTableSettings,
} from "@/ui/lib/expandedParticipantTable";
import {
  COLUMN_OPERATORS,
  FIELD_GROUP_LABELS,
  availableColumns,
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
import {
  ParticipantDetailsSheet,
  type AdminParticipant,
  type ParticipantDetailsActions,
} from "./AdminParticipantsView";

const ROW_HEIGHT = 40;
/** Keyboard resizing step, in px. */
const RESIZE_STEP = 20;
/** Typing pause, in ms, before the search is written to the URL. */
const SEARCH_DELAY = 300;

const SELECT_CLASS = "h-8 rounded-md border bg-background px-2 text-sm";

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
              <ColumnPicker groups={list.groups} available={available} settings={settings} onChange={save} />
              {canIncludeCancelled(list.groups) && (
                <label className="flex h-8 items-center gap-2 rounded-md border px-3 text-sm font-medium">
                  <Checkbox
                    checked={settings.includeCancelled}
                    onCheckedChange={(checked) => save({ ...settings, includeCancelled: checked === true })}
                  />
                  Включи отказаните
                </label>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDefaultSettings(settings, available)}
                onClick={() => save(defaultSettings(available))}
                className="gap-1.5 font-medium"
              >
                <RotateCcw className="size-4" />
                Изглед по подразбиране
              </Button>
            </>
          )}
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="gap-1.5 font-medium">
            <Minimize2 className="size-4" />
            Затвори разширения изглед
          </Button>
        </div>
      </div>

      {list && narrowed && (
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
            settings={settings}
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

/** The search and the outermost filter conditions, each removable. */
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
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 px-2"
        onClick={() => onChange({ ...settings, search: "", filters: emptyFilter() })}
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
  const headings = (Object.keys(FIELD_GROUP_LABELS) as FieldGroup[])
    .filter((group) => available.some((candidate) => fieldGroupOf(candidate, groups) === group));
  const setOperator = (op: FilterOperator) => {
    const keepsText = column.type === "text" && typeof condition.value === "string" && (op === "contains" || op === "equals");
    onChange({ field: column.id, op, ...(keepsText ? { value: condition.value } : op === "anyOf" ? { value: [] } : {}) });
  };

  return (
    <div className="flex flex-wrap items-start gap-2">
      <select
        aria-label="Поле"
        value={column.id}
        onChange={(event) => onChange(defaultCondition(available.find((candidate) => candidate.id === event.target.value)!))}
        className={cn(SELECT_CLASS, "max-w-56")}
      >
        {headings.map((group) => (
          <optgroup key={group} label={FIELD_GROUP_LABELS[group]}>
            {available.filter((candidate) => fieldGroupOf(candidate, groups) === group).map((candidate) => (
              <option key={candidate.id} value={candidate.id}>{candidate.label}</option>
            ))}
          </optgroup>
        ))}
      </select>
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

function ParticipantGrid({
  options,
  settings,
  onChange,
  onOpen,
}: {
  options: ReturnType<typeof expandedTableOptions>;
  settings: ExpandedTableSettings;
  onChange: (settings: ExpandedTableSettings) => void;
  onOpen: (id: string, opener: HTMLButtonElement) => void;
}) {
  const table = useReactTable({
    ...options,
    onColumnSizingChange: (updater: Updater<Record<string, number>>) =>
      onChange(setColumnWidths(settings, typeof updater === "function" ? updater(settings.widths) : updater)),
  });
  const rows = table.getRowModel().rows;
  const scrollElement = useRef<HTMLDivElement | null>(null);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollElement.current,
    getItemKey: (index) => rows[index]?.id ?? index,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });
  const columns = table.getVisibleLeafColumns();
  const gridTemplateColumns = `${columns.map((column) => `${column.getSize()}px`).join(" ")} minmax(0, 1fr)`;
  const resizing = table.getState().columnSizingInfo;

  return (
    <div
      ref={scrollElement}
      tabIndex={0}
      role="region"
      aria-label="Таблица с участници"
      className="min-h-0 flex-1 overflow-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <div
        role="table"
        aria-label="Участници"
        aria-rowcount={rows.length + 1}
        aria-colcount={columns.length}
        className="text-sm"
        style={{ minWidth: table.getTotalSize() }}
      >
        <div
          role="row"
          aria-rowindex={1}
          className="sticky top-0 z-10 grid border-b bg-muted"
          style={{ gridTemplateColumns }}
        >
          {table.getHeaderGroups()[0]?.headers.map((header, index) => {
            const label = header.column.columnDef.meta?.participantColumn?.label ?? header.id;
            return (
              <div
                key={header.id}
                role="columnheader"
                aria-colindex={index + 1}
                className="relative truncate py-2 pl-3 pr-4 text-left text-xs font-semibold text-muted-foreground"
                title={label}
              >
                {flexRender(header.column.columnDef.header, header.getContext())}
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
        <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => {
            const row = rows[item.index]!;
            return (
              <div
                key={row.id}
                role="row"
                aria-rowindex={item.index + 2}
                className="absolute left-0 grid w-full items-center border-b hover:bg-accent/50"
                style={{ height: ROW_HEIGHT, transform: `translateY(${item.start}px)`, gridTemplateColumns }}
                data-ph-mask
              >
                {row.getVisibleCells().map((cell, index) => {
                  const column = cell.column.columnDef.meta!.participantColumn!;
                  const text = formatColumnValue(column, cell.getValue<ReturnType<ParticipantColumn["value"]>>());
                  return (
                    <div
                      key={cell.id}
                      role="cell"
                      aria-colindex={index + 1}
                      title={text}
                      className="truncate px-3"
                    >
                      {column.id === "name" ? (
                        <button
                          type="button"
                          aria-label={`Отвори детайлите за ${text}`}
                          className="max-w-full truncate rounded-sm text-left font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          onClick={(event) => onOpen(row.id, event.currentTarget)}
                        >
                          {text}
                        </button>
                      ) : text}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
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
                  <label htmlFor={`column-${id}`} className="min-w-0 flex-1 truncate text-sm">{column.label}</label>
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
                  <label htmlFor={`column-${column.id}`} className="min-w-0 flex-1 truncate text-sm">{column.label}</label>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </PopoverContent>
    </Popover>
  );
}
