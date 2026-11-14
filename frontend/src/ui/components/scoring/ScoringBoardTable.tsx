import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Eye,
  Info,
  Pencil,
  Search,
} from "lucide-react";
import type {
  ScoringBoard,
  ScoringBoardJuror,
  ScoringBoardParticipant,
  ScoringState,
} from "@/core/entities";
import { GroupMembersSheet } from "./GroupMembersSheet";
import { PhaseLockInfo } from "./PhaseLockInfo";
import { WarningHint } from "./WarningHint";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/ui/components/ui/table";
import { formatSofiaDateTime, formatSofiaRelativeDateTime } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import {
  ALL_LABELS,
  NO_LABEL,
  boardLabelNames,
} from "@/ui/lib/categoryLabels";
import {
  type BoardColumn,
  type BoardColumns,
  type BoardSort,
  boardColumnOrder,
  defaultSortDirection,
  type SortDirection,
  type SubmissionFilter,
  formatPoints,
  headerLines,
  nothingToScoreReason,
  phaseLockReason,
  TIE_COLORS,
  tieGroups,
  tieKey,
  visibleBoardRows,
} from "@/ui/lib/scoringBoard";

const STATE_LABEL: Record<ScoringState, string> = {
  todo: "За оценяване",
  draft: "Чернова",
  finished: "Оценено",
};
const STATE_VARIANT: Record<ScoringState, "neutral" | "warning" | "success"> = {
  todo: "neutral",
  draft: "warning",
  finished: "success",
};


export const GROUP_NOT_COMING_HINT =
  "Член на групата е отбелязан „Няма да дойде“, затова групата не може да предава и да се оценява. Махнете го от групата в „Групи участници“ или махнете отбелязването.";
const NO_GROUP_HINT =
  "Участникът няма група. В груповата категория се оценява само цялата група — първо го сложете в група в „Групи участници“.";

/** A juror whose name could not be looked up; never their account ID. */
export const UNKNOWN_JUROR = "Неизвестен член на журито";

/** „Коригирай“: a word, or in the new column order a pencil. */
function CorrectButton({
  icon,
  onClick,
  disabled,
}: {
  icon: boolean;
  onClick: () => void;
  disabled: boolean;
}) {
  return icon ? (
    <Button
      variant="ghost"
      size="icon-sm"
      className="text-destructive hover:text-destructive"
      onClick={onClick}
      disabled={disabled}
      aria-label="Коригирай"
      title="Коригирай"
    >
      <Pencil />
    </Button>
  ) : (
    <Button variant="destructive" size="sm" onClick={onClick} disabled={disabled}>
      Коригирай
    </Button>
  );
}

export function ScoringBoardTable({
  board,
  isHighlighted,
  fill = false,
  columns = "new",
  sort,
  direction,
  onSortChange,
  mineOnly,
  onMineOnlyChange,
  onScore,
  onCorrectMine,
  onMarkTurnedIn,
  onCorrect,
}: {
  board: ScoringBoard;
  /** Rows someone else just changed, highlighted for a moment. */
  isHighlighted: (registrationId: string) => boolean;
  /** The expanded view: the table fills the remaining height and scrolls inside it. */
  fill?: boolean;
  /** Column order; the new one puts totals, status and actions right after the name. */
  columns?: BoardColumns;
  sort: BoardSort;
  direction: SortDirection;
  onSortChange: (sort: BoardSort, direction: SortDirection) => void;
  mineOnly: boolean;
  onMineOnlyChange: (mineOnly: boolean) => void;
  onScore: (participant: ScoringBoardParticipant) => void;
  /** A juror corrects their own finished scores. */
  onCorrectMine: (participant: ScoringBoardParticipant) => void;
  onMarkTurnedIn: (participant: ScoringBoardParticipant) => void;
  onCorrect: (
    participant: ScoringBoardParticipant,
    juror: ScoringBoardJuror,
  ) => void;
}) {
  const [query, setQuery] = useState("");
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  // Narrows the rows by label (the jury forms groups from them); no part of the ranking.
  const [labelFilter, setLabelFilter] = useState(ALL_LABELS);
  const [submission, setSubmission] = useState<SubmissionFilter | undefined>();
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  // The group whose members the side panel lists.
  const [membersOf, setMembersOf] = useState<string | null>(null);
  const shownGroup =
    board.participants.find((p) => p.group?.id === membersOf)?.group ?? null;
  const searchRef = useRef<HTMLInputElement>(null);

  // Ctrl/⌘+F jumps to the participant search instead of the browser's find.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const ties = useMemo(() => tieGroups(board.participants), [board]);

  // Whoever watches the board without scoring on it (admins, coordinators)
  // gets „Само неоценени“ instead of a juror's „Само неоценени от мен“ (the
  // same URL flag): who is not yet fully scored by the jury.
  const watchesUnscored = board.seesAll && !board.canScore;
  const unscoredOnly = watchesUnscored && mineOnly;
  const rows = useMemo(
    () =>
      visibleBoardRows(board.participants, {
        query,
        mineOnly: mineOnly && !watchesUnscored,
        unscoredOnly,
        duplicatesOnly,
        submission,
        label: labelFilter,
        sort,
        direction,
      }),
    [board, query, mineOnly, unscoredOnly, duplicatesOnly, submission, labelFilter, sort, direction],
  );

  const { isAdmin, seesAll, canScore } = board;
  const locked = useMemo(
    () => new Set(board.lockedCriterionIds),
    [board.lockedCriterionIds],
  );
  const lockedById = useMemo(
    () => new Map(board.lockedCriteria.map((c) => [c.id, c])),
    [board.lockedCriteria],
  );
  /** Why one criterion is locked: its phase still to come, or over. */
  const criterionLockReason = (id: string) => {
    const c = lockedById.get(id);
    return phaseLockReason(c?.phaseName ?? null, board.currentPhaseName, c?.upcoming ?? false);
  };
  /** Why a row has nothing to score now: every one of its criteria is locked. */
  const rowLockReason = (criterionIds: string[]) =>
    nothingToScoreReason(
      criterionIds.flatMap((id) => lockedById.get(id) ?? []),
      board.currentPhaseName,
    ) ?? phaseLockReason(null, board.currentPhaseName);
  const rowLockUpcoming = (criterionIds: string[]) =>
    criterionIds.every((id) => lockedById.get(id)?.upcoming);
  // A juror whose every criterion here is of another phase: said once, on top.
  const boardLockNotice =
    canScore && !seesAll && board.criteria.length > 0 &&
    board.criteria.every((c) => locked.has(c.id))
      ? rowLockReason(board.criteria.map((c) => c.id))
      : null;
  // The viewer's own column: a juror's, even when the event is not running.
  const showMine = board.participants.some((p) => p.myScores !== null);
  const showSubcategory =
    board.scope.subcategoryId === null &&
    board.participants.some((p) => p.subcategoryName);
  const labelNames = useMemo(() => boardLabelNames(board.participants), [board]);
  const showLabel = board.participants.some((p) => p.categoryLabelName);
  const order = boardColumnOrder(columns, (column) =>
    column === "subcategory"
      ? showSubcategory
      : column === "label"
        ? showLabel
        : column === "mine"
          ? showMine
          : column === "automatic"
            ? board.hasAutomatic
            : true,
  );
  // The new order shows „Преглед“ and „Коригирай“ as an eye and a pencil.
  const iconActions = columns === "new";
  const columnCount =
    (seesAll ? 1 : 0) +
    2 +
    (showSubcategory ? 1 : 0) +
    (showLabel ? 1 : 0) +
    board.criteria.length +
    (showMine ? 1 : 0) +
    (board.hasAutomatic ? 1 : 0) +
    4;

  const toggleSort = (column: BoardSort) => {
    if (sort === column) {
      onSortChange(column, direction === "asc" ? "desc" : "asc");
    } else {
      onSortChange(column, defaultSortDirection(column));
    }
  };

  const sortIcon = (column: BoardSort) =>
    sort !== column ? null : direction === "asc" ? (
      <ArrowUp className="size-3.5 shrink-0" />
    ) : (
      <ArrowDown className="size-3.5 shrink-0" />
    );

  /** A heading that sorts by its column; a second click turns the order. */
  const sortHead = (column: BoardSort, label: string, right = false) => (
    <TableHead className={right ? "text-right" : undefined}>
      <button
        type="button"
        className={cn("flex items-center gap-1", right && "ml-auto")}
        onClick={() => toggleSort(column)}
      >
        {right && sortIcon(column)}
        {label}
        {!right && sortIcon(column)}
      </button>
    </TableHead>
  );

  const headCell = (column: BoardColumn) => {
    switch (column) {
      case "code":
        return sortHead("code", "Код");
      case "name":
        return sortHead("name", "Име");
      case "subcategory":
        return sortHead("subcategory", "Възрастова група");
      case "label":
        return sortHead("label", "Етикет");
      case "criteria":
        return (
          <>
            {board.criteria.map((c) => (
              <TableHead
                key={c.id}
                className="h-auto py-1.5 text-right whitespace-normal"
              >
                {/* A long name goes onto two lines broken at the middle
                    word, so the column is only as wide as its longer line
                    (wrapped text keeps its box at the full width); the
                    points stay beside it, centred. */}
                <div className="ml-auto flex w-max items-center justify-end gap-1">
                  {locked.has(c.id) && (
                    <span className="shrink-0">
                      <PhaseLockInfo reason={criterionLockReason(c.id)} />
                    </span>
                  )}
                  <button
                    type="button"
                    className="flex items-center gap-1 text-right"
                    onClick={() => toggleSort(`criterion:${c.id}`)}
                  >
                    {sortIcon(`criterion:${c.id}`)}
                    <span className="leading-tight" title={c.name}>
                      {headerLines(c.name).map((line, i) => (
                        <span key={i} className="block max-w-52 truncate">
                          {line}
                        </span>
                      ))}
                    </span>
                    <span className="shrink-0 pl-1.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                      /{c.maxPoints}
                    </span>
                  </button>
                </div>
              </TableHead>
            ))}
          </>
        );
      case "mine":
        return sortHead("mine", "Мое общо", true);
      case "automatic":
        return sortHead("automatic", "Автоматични", true);
      case "jury":
        return sortHead("jury", "Средно жури", true);
      case "total":
        return sortHead("total", "Общо", true);
      case "status":
        return <TableHead>Статус</TableHead>;
      case "actions":
        return <TableHead />;
    }
  };

  const rowCell = (column: BoardColumn, p: ScoringBoardParticipant) => {
    // „Няма да дойде“: grey and faded at the bottom, nothing to do.
    const notComing = !p.willAttend;
    // A group category's row nobody can turn in or score yet.
    const blocked = p.scoringBlocked !== null;
    switch (column) {
      case "code":
        return (
          <TableCell className="font-mono font-medium tabular-nums">
            {p.group ? "—" : String(p.code)}
          </TableCell>
        );
      case "name":
        return (
          <TableCell>
            {p.group ? (
              <span className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  className="text-left font-medium underline-offset-4 hover:underline"
                  title="Покажи членовете на групата"
                  onClick={() => setMembersOf(p.group!.id)}
                >
                  {p.group.name || "Група"}
                </button>
                <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                  {p.group.members.length}{" "}
                  {p.group.members.length === 1 ? "член" : "членове"}
                </span>
                {p.scoringBlocked === "member_not_coming" && (
                  <WarningHint text={GROUP_NOT_COMING_HINT} />
                )}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                {p.name ?? "—"}
                {p.scoringBlocked === "no_group" && (
                  <>
                    <Badge variant="warning">Без група</Badge>
                    <WarningHint text={NO_GROUP_HINT} />
                  </>
                )}
              </span>
            )}
          </TableCell>
        );
      case "subcategory":
        return (
          <TableCell className="text-xs">
            {p.subcategoryName ?? "—"}
          </TableCell>
        );
      case "label":
        return (
          <TableCell className="text-xs">
            {p.categoryLabelName ?? "—"}
          </TableCell>
        );
      case "criteria":
        return (
          <>
            {board.criteria.map((c) => (
              <TableCell key={c.id} className="text-right tabular-nums">
                {!p.criterionIds.includes(c.id)
                  ? ""
                  : seesAll
                    ? formatPoints(p.criteriaAverages?.[c.id])
                    : formatPoints(p.myScores?.[c.id])}
              </TableCell>
            ))}
          </>
        );
      case "mine":
        return (
          <TableCell className="text-right tabular-nums">
            {formatPoints(p.myTotal)}
          </TableCell>
        );
      case "automatic":
        return (
          <TableCell className="text-right tabular-nums">
            {formatPoints(p.externalTotal)}
          </TableCell>
        );
      case "jury":
        return (
          <TableCell className="text-right tabular-nums">
            {p.finishedJurors > 0 ? formatPoints(p.juryTotal) : "—"}
          </TableCell>
        );
      case "total":
        return (
          <TableCell className="text-right font-semibold tabular-nums">
            {formatPoints(p.total)}
          </TableCell>
        );
      case "status":
        return (
          <TableCell>
            <div className="flex flex-wrap gap-1">
              {notComing ? (
                <Badge
                  variant="neutral"
                  title="Отбелязан е, че няма да дойде. Работата му не може да се предава или оценява, докато отбелязването не се махне."
                >
                  Няма да дойде
                </Badge>
              ) : !p.turnedIn ? (
                <Badge variant="neutral">Не е предал</Badge>
              ) : (
                <>
                  {!p.attended && (
                    <Badge
                      variant="warning"
                      title={
                        p.group
                          ? "Групата е предала, но не всички членове са отбелязани като пристигнали в Регистратурата"
                          : "Предал е, но не е отбелязан като пристигнал в Регистратурата"
                      }
                    >
                      {p.group ? "Не всички са пристигнали" : "Не е пристигнал"}
                    </Badge>
                  )}
                  {p.myState && (
                    <Badge variant={STATE_VARIANT[p.myState]}>
                      {p.capacityReached
                        ? "Запълнено"
                        : STATE_LABEL[p.myState]}
                    </Badge>
                  )}
                  <Badge
                    variant="outline"
                    className="whitespace-nowrap tabular-nums"
                  >
                    Оценили {p.finishedJurors}/
                    {p.maxExaminers || "∞"}
                  </Badge>
                </>
              )}
            </div>
            {p.turnedInAt && (
              <div
                className="mt-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums"
                title={formatSofiaDateTime(p.turnedInAt)}
              >
                Предал {formatSofiaRelativeDateTime(p.turnedInAt)}
              </div>
            )}
          </TableCell>
        );
      case "actions":
        return (
          <TableCell className="text-right">
            {/* Only the scoring admin marks turn-in here; a juror waits for the desk. */}
            {isAdmin && !p.turnedIn && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onMarkTurnedIn(p)}
                disabled={notComing || blocked}
              >
                Предал
              </Button>
            )}
            {canScore &&
              p.turnedIn &&
              (p.criterionIds.length > 0 &&
              p.criterionIds.every((id) => locked.has(id)) ? (
                // Nothing of the current phase to score here.
                <span className="inline-flex items-center gap-1.5">
                  <Button variant="ghost" size="sm" disabled>
                    {rowLockUpcoming(p.criterionIds) ? "Предстои" : "Заключено"}
                  </Button>
                  <PhaseLockInfo reason={rowLockReason(p.criterionIds)} />
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  {iconActions && p.myState === "finished" && !p.capacityReached ? (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => onScore(p)}
                      aria-label="Преглед"
                      title="Преглед"
                    >
                      <Eye />
                    </Button>
                  ) : (
                    <Button
                      variant={p.myState === "finished" ? "ghost" : "outline"}
                      size="sm"
                      onClick={() => onScore(p)}
                      // A finished one can still be looked at.
                      disabled={
                        p.capacityReached ||
                        ((notComing || blocked) && p.myState !== "finished")
                      }
                    >
                      {p.capacityReached
                        ? "Недостъпно"
                        : p.myState === "finished"
                          ? "Преглед"
                          : "Оцени"}
                    </Button>
                  )}
                  {p.myState === "finished" && (
                    <CorrectButton
                      icon={iconActions}
                      onClick={() => onCorrectMine(p)}
                      disabled={notComing || blocked}
                    />
                  )}
                </span>
              ))}
            {board.jurorRoleMissing && p.turnedIn && (
              // Assigned, but without the juror's role: shown, not usable.
              <span className="inline-flex items-center gap-1.5">
                <Button variant="outline" size="sm" disabled>
                  Оцени
                </Button>
                <WarningHint text="Нямате роля „Жури“, затова не можете да оценявате. Съобщете на някой от екипа." />
              </span>
            )}
          </TableCell>
        );
    }
  };

  const jurorCell = (
    column: BoardColumn,
    p: ScoringBoardParticipant,
    juror: ScoringBoardJuror,
  ) => {
    const disabled = !p.willAttend || p.scoringBlocked !== null;
    switch (column) {
      case "code":
        return (
          <TableCell colSpan={2} className="pl-6">
            {juror.name ?? UNKNOWN_JUROR}
          </TableCell>
        );
      case "name":
        return null;
      case "criteria":
        return (
          <>
            {board.criteria.map((c) => (
              <TableCell
                key={c.id}
                className="text-right tabular-nums"
              >
                {p.criterionIds.includes(c.id)
                  ? formatPoints(juror.scores[c.id])
                  : ""}
              </TableCell>
            ))}
          </>
        );
      case "jury":
        return (
          <TableCell className="text-right tabular-nums">
            {formatPoints(juror.total)}
          </TableCell>
        );
      case "status":
        return (
          <TableCell>
            <Badge variant={STATE_VARIANT[juror.state]}>
              {STATE_LABEL[juror.state]}
            </Badge>
          </TableCell>
        );
      case "actions":
        return (
          <TableCell className="text-right">
            {isAdmin && juror.state !== "todo" && (
              <CorrectButton
                icon={iconActions}
                onClick={() => onCorrect(p, juror)}
                disabled={disabled}
              />
            )}
          </TableCell>
        );
      default:
        return <TableCell />;
    }
  };

  return (
    <div className={cn(fill ? "flex min-h-0 flex-1 flex-col gap-3" : "space-y-3")}>
      {boardLockNotice && (
        <p
          role="status"
          className="flex gap-2 rounded-md border border-border bg-muted/50 p-3 text-sm"
        >
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          {boardLockNotice}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            type="search"
            placeholder="Търсене по код или име (Ctrl/⌘+F)"
            className="bg-card pl-8"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {(canScore || watchesUnscored) && (
          <div className="flex items-center gap-2">
            <Checkbox
              id="mine-only"
              checked={mineOnly}
              onCheckedChange={(checked) => onMineOnlyChange(checked === true)}
            />
            <Label htmlFor="mine-only" className="text-sm font-normal">
              {watchesUnscored ? "Само неоценени" : "Само неоценени от мен"}
            </Label>
          </div>
        )}
        {/* The two exclude each other: ticking one clears the other. */}
        {(
          [
            ["unchecked", "Само непроверените"],
            ["not_turned_in", "Само непредалите"],
          ] as const
        ).map(([value, label]) => (
          <div key={value} className="flex items-center gap-2">
            <Checkbox
              id={`submission-${value}`}
              checked={submission === value}
              onCheckedChange={(checked) =>
                setSubmission(checked === true ? value : undefined)
              }
            />
            <Label
              htmlFor={`submission-${value}`}
              className="text-sm font-normal"
            >
              {label}
            </Label>
          </div>
        ))}
        {labelNames.length > 0 && (
          <Select value={labelFilter} onValueChange={setLabelFilter}>
            <SelectTrigger className="w-44 bg-card" aria-label="Филтър по етикет">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_LABELS}>Всички етикети</SelectItem>
              {labelNames.map((label) => (
                <SelectItem key={label} value={label}>
                  {label}
                </SelectItem>
              ))}
              <SelectItem value={NO_LABEL}>Без етикет</SelectItem>
            </SelectContent>
          </Select>
        )}
        {(ties.size > 0 || duplicatesOnly) && (
          <div className="flex items-center gap-2">
            <Checkbox
              id="duplicates-only"
              checked={duplicatesOnly}
              onCheckedChange={(checked) => setDuplicatesOnly(checked === true)}
            />
            <Label htmlFor="duplicates-only" className="text-sm font-normal">
              Само дубликати
            </Label>
          </div>
        )}
        <span className="ml-auto text-xs tabular-nums text-muted-foreground">
          {rows.length} от {board.participants.length} участници
        </span>
      </div>

      {board.topNRestricted && (
        <p className="text-xs text-muted-foreground">
          Текущият етап е само за класиралите се — показани са само те.
        </p>
      )}

      <div
        className={cn(
          "overflow-x-auto rounded-md border bg-card",
          // As wide as its columns need, not the page: no stretched gaps
          // between them; a wider table scrolls sideways. The expanded view
          // fills the screen and its columns share the room.
          !fill && "w-fit max-w-full",
          // The table's own container scrolls both ways under a pinned header.
          fill &&
            "min-h-0 flex-1 overflow-hidden [&>[data-slot=table-container]]:h-full [&>[data-slot=table-container]]:overflow-auto",
        )}
      >
        <Table
          className={cn(
            fill ? "w-full" : "w-auto",
            // A little more room between the columns.
            "[&_td]:px-3 [&_th]:px-3",
          )}
        >
          <TableHeader
            className={cn(fill && "sticky top-0 z-10 bg-card shadow-[inset_0_-1px_0_var(--border)]")}
          >
            <TableRow>
              {seesAll && <TableHead className="w-8" />}
              {order.map((column) => (
                <Fragment key={column}>{headCell(column)}</Fragment>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody className="text-base">
            {rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={columnCount}
                  className="py-10 text-center text-sm text-muted-foreground"
                >
                  {board.participants.length === 0
                    ? "Все още няма участници тук."
                    : "Няма участници, които отговарят на търсенето."}
                </TableCell>
              </TableRow>
            )}
            {rows.map((p) => {
              const group = ties.get(tieKey(p.total));
              // „Няма да дойде“: grey and faded at the bottom, nothing to do.
              const notComing = !p.willAttend;
              const tint =
                group === undefined || notComing
                  ? undefined
                  : TIE_COLORS[group % TIE_COLORS.length];
              const isExpanded = expanded.has(p.registrationId);
              return (
                <Fragment key={p.registrationId}>
                  <TableRow
                    className={cn(
                      tint,
                      !p.turnedIn && "text-muted-foreground",
                      notComing && "bg-muted/50 text-muted-foreground opacity-60",
                      isHighlighted(p.registrationId) && "live-highlight-row",
                    )}
                  >
                    {seesAll && (
                      <TableCell className="w-8 pr-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          aria-label={
                            isExpanded ? "Скрий журито" : "Покажи журито"
                          }
                          onClick={() =>
                            setExpanded((prev) => {
                              const next = new Set(prev);
                              if (next.has(p.registrationId)) {
                                next.delete(p.registrationId);
                              } else {
                                next.add(p.registrationId);
                              }
                              return next;
                            })
                          }
                        >
                          {isExpanded ? (
                            <ChevronDown className="size-4" />
                          ) : (
                            <ChevronRight className="size-4" />
                          )}
                        </Button>
                      </TableCell>
                    )}
                    {order.map((column) => (
                      <Fragment key={column}>{rowCell(column, p)}</Fragment>
                    ))}
                  </TableRow>
                  {seesAll &&
                    isExpanded &&
                    (p.jurors?.length ? (
                      p.jurors.map((juror) => (
                        <TableRow
                          key={`${p.registrationId}-${juror.subject}`}
                          className="bg-muted/30 text-sm"
                        >
                          <TableCell />
                          {order.map((column) => (
                            <Fragment key={column}>
                              {jurorCell(column, p, juror)}
                            </Fragment>
                          ))}
                        </TableRow>
                      ))
                    ) : (
                      <TableRow className="bg-muted/30">
                        <TableCell
                          colSpan={columnCount}
                          className="pl-14 text-sm text-muted-foreground"
                        >
                          Няма разпределено жури за този участник.
                        </TableCell>
                      </TableRow>
                    ))}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <GroupMembersSheet
        group={shownGroup}
        onOpenChange={(open) => {
          if (!open) setMembersOf(null);
        }}
      />
    </div>
  );
}
