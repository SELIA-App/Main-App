import { X } from "lucide-react";
import { useSubcategories } from "@/application/categories";
import type { JuryAssignmentDto } from "@/core/entities";
import type { JuryGrouping } from "@/ui/hooks/useJuryGrouping";
import { Button } from "@/ui/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/ui/components/ui/table";
import { WarningHint } from "./WarningHint";

const ALL_GROUPS = "Всички възрастови групи";

// On a phone each row stacks: its heading cell above its chips, full width,
// wrapping instead of scrolling sideways; the column headings are left out.
const STACKED_ROW = "max-sm:flex max-sm:flex-col max-sm:py-1";
const STACKED_CELL = "whitespace-normal max-sm:w-full max-sm:px-4";
const STACKED_HEADER = "max-sm:hidden";

/** Confirmed registrations in a category or age group: who came, who won't. */
export interface RegistrationCounts {
  registered: number;
  arrived: number;
  notComing: number;
}

/** „24 регистрирани · 18 дошли · 2 няма да дойдат“, muted. */
function CountsLine({ counts }: { counts: RegistrationCounts | null }) {
  if (!counts) return null;
  return (
    <span className="block text-xs font-normal text-muted-foreground tabular-nums">
      {counts.registered} регистрирани · {counts.arrived} дошли ·{" "}
      {counts.notComing} няма да дойдат
    </span>
  );
}

export function JuryGroupingToggle({
  value,
  onChange,
}: {
  value: JuryGrouping;
  onChange: (grouping: JuryGrouping) => void;
}) {
  return (
    <div role="group" aria-label="Групиране" className="inline-flex rounded-md border bg-card p-0.5">
      {(
        [
          ["category", "По категория"],
          ["judge", "По човек"],
        ] as const
      ).map(([grouping, label]) => (
        <Button
          key={grouping}
          type="button"
          size="sm"
          variant={value === grouping ? "secondary" : "ghost"}
          aria-pressed={value === grouping}
          onClick={() => onChange(grouping)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}

/** One assignment as a chip with its own remove button. */
function Chip({
  label,
  warning,
  onRemove,
}: {
  label: string;
  /** What is wrong with the juror, if anything. */
  warning?: string | null;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-md border bg-background py-0.5 pr-0.5 pl-2 text-sm">
      {warning && <WarningHint text={warning} />}
      <span className="min-w-0 break-words">{label}</span>
      <Button
        variant="ghost"
        size="icon"
        className="size-7 shrink-0"
        onClick={onRemove}
        aria-label={`Премахни разпределението: ${label}`}
      >
        <X className="size-3.5 text-destructive" />
      </Button>
    </span>
  );
}

interface TableProps {
  assignments: JuryAssignmentDto[];
  categories: { id: string; name: string }[];
  judgeName: (subject: string) => string;
  /** What is wrong with a juror (no juror's role, no profile), or null. */
  judgeWarning: (subject: string) => string | null;
  /** Null phase: „Всички етапи“. */
  phaseName: (id: string | null) => string;
  /** Asks first; `label` says who and what, for the confirmation. */
  onRemove: (assignmentId: string, label: string) => void;
  /**
   * The registrations of a category (`subcategoryId` undefined) or of one of
   * its age groups; null while they load.
   */
  counts: (categoryId: string, subcategoryId?: string) => RegistrationCounts | null;
}

/** The jury of one category: a heading row, then a row per age group. */
function CategoryRows({
  category,
  assignments,
  judgeName,
  judgeWarning,
  phaseName,
  onRemove,
  counts,
}: Omit<TableProps, "categories"> & { category: { id: string; name: string } }) {
  const subcategories = useSubcategories(category.id);
  const order = (subcategories.data ?? []).map((s) => s.id);
  const keys = [...new Set(assignments.map((a) => a.subcategoryId))].sort(
    (a, b) =>
      (a === null ? -1 : order.indexOf(a) === -1 ? order.length : order.indexOf(a)) -
      (b === null ? -1 : order.indexOf(b) === -1 ? order.length : order.indexOf(b)),
  );
  const groupName = (id: string | null) =>
    id === null
      ? ALL_GROUPS
      : (subcategories.data?.find((s) => s.id === id)?.name ?? "възрастова група");

  return (
    <>
      <TableRow className="bg-muted/50 hover:bg-muted/50">
        <TableCell colSpan={2} className={`font-semibold ${STACKED_CELL}`}>
          {category.name}
          <CountsLine counts={counts(category.id)} />
        </TableCell>
      </TableRow>
      {keys.map((key) => (
        <TableRow key={key ?? "all"} className={STACKED_ROW}>
          <TableCell className={`align-top text-muted-foreground sm:w-56 ${STACKED_CELL}`}>
            {groupName(key)}
            {key !== null && <CountsLine counts={counts(category.id, key)} />}
          </TableCell>
          <TableCell className={STACKED_CELL}>
            <div className="flex flex-col items-start gap-1.5">
              {assignments
                .filter((a) => a.subcategoryId === key)
                .sort((a, b) =>
                  judgeName(a.jurySubject).localeCompare(judgeName(b.jurySubject), "bg"),
                )
                .map((a) => (
                  <Chip
                    key={a.id}
                    warning={judgeWarning(a.jurySubject)}
                    label={
                      a.phaseId
                        ? `${judgeName(a.jurySubject)} · ${phaseName(a.phaseId)}`
                        : judgeName(a.jurySubject)
                    }
                    onRemove={() =>
                      onRemove(
                        a.id,
                        `${judgeName(a.jurySubject)} — ${category.name} · ${groupName(key)} · ${phaseName(a.phaseId)}`,
                      )
                    }
                  />
                ))}
            </div>
          </TableCell>
        </TableRow>
      ))}
    </>
  );
}

/** What one assignment covers: „Категория · Група · Етап“. */
function AssignmentChip({
  assignment: a,
  judgeName,
  categoryName,
  phaseName,
  onRemove,
}: {
  assignment: JuryAssignmentDto;
  judgeName: string;
  categoryName: string;
  phaseName: (id: string | null) => string;
  onRemove: (label: string) => void;
}) {
  // Shared cache per category, so each category is read once.
  const subcategories = useSubcategories(a.subcategoryId ? a.categoryId : undefined);
  const group = a.subcategoryId
    ? (subcategories.data?.find((s) => s.id === a.subcategoryId)?.name ?? "възрастова група")
    : ALL_GROUPS;
  const label = `${categoryName} · ${group} · ${phaseName(a.phaseId)}`;
  return <Chip label={label} onRemove={() => onRemove(`${judgeName} — ${label}`)} />;
}

/**
 * The jury assignments as a table: by category (a heading per category, a
 * row per age group with its jurors) or by person (a row per juror with what
 * they judge). Every assignment is on a line of its own, with a remove
 * button that asks first.
 */
export function JuryAssignmentsTable({
  grouping,
  ...props
}: TableProps & { grouping: JuryGrouping }) {
  const { assignments, categories, judgeName, judgeWarning, phaseName, onRemove } = props;
  const position = (categoryId: string) => {
    const index = categories.findIndex((c) => c.id === categoryId);
    return index === -1 ? categories.length : index;
  };

  if (grouping === "category") {
    const shown = [...new Set(assignments.map((a) => a.categoryId))]
      .sort((a, b) => position(a) - position(b))
      .map((id) => categories.find((c) => c.id === id) ?? { id, name: "Категория" });
    return (
      <Table>
        <TableHeader className={STACKED_HEADER}>
          <TableRow>
            <TableHead>Възрастова група</TableHead>
            <TableHead>Жури</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((category) => (
            <CategoryRows
              key={category.id}
              category={category}
              {...props}
              assignments={assignments.filter((a) => a.categoryId === category.id)}
            />
          ))}
        </TableBody>
      </Table>
    );
  }

  const judges = [...new Set(assignments.map((a) => a.jurySubject))].sort((a, b) =>
    judgeName(a).localeCompare(judgeName(b), "bg"),
  );
  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? "—";
  return (
    <Table>
      <TableHeader className={STACKED_HEADER}>
        <TableRow>
          <TableHead>Член на журито</TableHead>
          <TableHead>Оценява</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {judges.map((subject) => (
          <TableRow key={subject} className={STACKED_ROW}>
            <TableCell className={`align-top font-medium sm:w-56 ${STACKED_CELL}`}>
              <span className="inline-flex items-center gap-1.5">
                {judgeName(subject)}
                {judgeWarning(subject) && (
                  <WarningHint text={judgeWarning(subject)!} />
                )}
              </span>
            </TableCell>
            <TableCell className={STACKED_CELL}>
              <div className="flex flex-col items-start gap-1.5">
                {assignments
                  .filter((a) => a.jurySubject === subject)
                  .sort((a, b) => position(a.categoryId) - position(b.categoryId))
                  .map((a) => (
                    <AssignmentChip
                      key={a.id}
                      assignment={a}
                      judgeName={judgeName(subject)}
                      categoryName={categoryName(a.categoryId)}
                      phaseName={phaseName}
                      onRemove={(label) => onRemove(a.id, label)}
                    />
                  ))}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
