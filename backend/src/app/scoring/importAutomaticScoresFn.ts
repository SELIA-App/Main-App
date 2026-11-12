import {
  DomainError,
  participationIn,
  type Category,
  type CategoryRepository,
  type Criterion,
  type CriterionRepository,
  type ImportAutomaticScoreRow,
  type ImportScoresCategorySummary,
  type ImportScoresCheck,
  type ImportScoresError,
  type ImportScoresResult,
  type ImportScoresWarning,
  type ParticipantLogisticsRepository,
  type Registration,
  type RegistrationRepository,
  type ScoreRepository,
} from "../../core";
import { IngestValidationError } from "./ingestExternalScoresFn";
import { isActive } from "./scoringUnit";

/** The import was sent although its check still has errors. */
export class ImportHasErrorsError extends DomainError {
  readonly status = 400 as const;
  constructor(
    message = "Файлът има грешки. Поправете ги и опитайте отново.",
  ) {
    super(message);
  }
}

interface Payload {
  eventId: string;
  criteria: { categoryId: string; criterionName: string }[];
  rows: ImportAutomaticScoreRow[];
}

interface Deps {
  categoryRepository: Pick<CategoryRepository, "get">;
  criterionRepository: Pick<CriterionRepository, "listByEventCategory">;
  registrationRepository: Pick<RegistrationRepository, "listByEvent">;
  participantLogisticsRepository: Pick<
    ParticipantLogisticsRepository,
    "listByEvent"
  >;
  scoreRepository: Pick<
    ScoreRepository,
    "listByRegistrationIds" | "replaceAutomaticScore"
  >;
}

/** Who the CSV import writes its points as. */
const CSV_IMPORT_SUBJECT = "csv-import";

/** The first data row of a CSV is its second line, after the header. */
const lineOf = (index: number) => String(index + 2);

interface Picked {
  category: Category;
  criterion: Criterion;
}

interface Planned {
  registrationId: string;
  criterionId: string;
  value: number;
}

/**
 * Parses points as typed: digits, optionally a decimal comma or point. Spaces
 * are ignored. Returns "invalid" for anything else (negative, text, empty) and
 * "tooManyDecimals" past two decimals.
 */
function parsePoints(raw: string): number | "invalid" | "tooManyDecimals" {
  const text = raw.replace(/[\s ]/g, "").replace(",", ".");
  const match = /^\d+(?:\.(\d+))?$/.exec(text);
  if (!match) return "invalid";
  if ((match[1]?.length ?? 0) > 2) return "tooManyDecimals";
  return Number(text);
}

/** The picked criteria, refusing what the dialog never offers. */
async function resolvePicked(
  eventId: string,
  criteria: Payload["criteria"],
  deps: Deps,
): Promise<Picked[]> {
  const picked: Picked[] = [];
  for (const { categoryId, criterionName } of criteria) {
    const category = await deps.categoryRepository.get(categoryId);
    if (!category || category.eventId !== eventId) {
      throw new IngestValidationError(
        `Категорията ${categoryId} не е намерена в това състезание`,
      );
    }
    if (category.isGroup) {
      throw new IngestValidationError(
        `„${category.name}“ е групова категория: точките в нея не могат да се вмъкват от файл`,
      );
    }
    if (picked.some((p) => p.category.id === category.id)) {
      throw new IngestValidationError(
        `В „${category.name}“ може да се избере само един автоматичен критерий`,
      );
    }
    const criterion = (
      await deps.criterionRepository.listByEventCategory(eventId, categoryId)
    ).find((candidate) => candidate.name === criterionName);
    if (!criterion || !criterion.isAutomatic) {
      throw new IngestValidationError(
        `Автоматичният критерий „${criterionName}“ не е намерен в „${category.name}“`,
      );
    }
    picked.push({ category, criterion });
  }
  return picked;
}

/** Collects issue items per (kind, category), keeping first-seen order. */
class IssueList<K extends string> {
  private readonly byKey = new Map<
    string,
    { kind: K; category: Category | null; items: string[] }
  >();

  add(kind: K, category: Category | null, item: string) {
    const key = `${kind}\u0000${category?.id ?? ""}`;
    const issue = this.byKey.get(key) ?? { kind, category, items: [] };
    if (!issue.items.includes(item)) issue.items.push(item);
    this.byKey.set(key, issue);
  }

  list() {
    return [...this.byKey.values()].map(({ kind, category, items }) => ({
      kind,
      categoryId: category?.id ?? null,
      categoryName: category?.name ?? null,
      items,
    }));
  }
}

/**
 * Checks a CSV of automatic points against the picked criteria and, unless
 * `write` is false, writes them. Points may be inserted before the work is
 * turned in. Each row's code is looked up among the
 * event's registrations; the row lands on the picked criterion of the one
 * picked category the person takes part in. Any error blocks the whole import;
 * warnings (codes outside the picked categories, participants missing from
 * the file) do not. Writing replaces earlier automatic points.
 */
export async function importAutomaticScoresFn(
  payload: Payload & { write: false },
  deps: Deps,
): Promise<ImportScoresCheck>;
export async function importAutomaticScoresFn(
  payload: Payload & { write: true },
  deps: Deps,
): Promise<ImportScoresResult>;
export async function importAutomaticScoresFn(
  { eventId, criteria, rows, write }: Payload & { write: boolean },
  deps: Deps,
): Promise<ImportScoresCheck | ImportScoresResult> {
  const picked = await resolvePicked(eventId, criteria, deps);
  const pickedByCategory = new Map(picked.map((p) => [p.category.id, p]));

  const registrations = await deps.registrationRepository.listByEvent(eventId);
  // A code may be left on a cancelled registration beside its active one.
  const byCode = new Map<string, Registration>();
  for (const registration of registrations) {
    const current = byCode.get(registration.code);
    if (!current || (!isActive(current) && isActive(registration))) {
      byCode.set(registration.code, registration);
    }
  }
  const notComing = new Set(
    (await deps.participantLogisticsRepository.listByEvent(eventId))
      .filter((logistics) => !logistics.willAttend)
      .map((logistics) => logistics.registrationId),
  );

  const errors = new IssueList<ImportScoresError["kind"]>();
  const warnings = new IssueList<ImportScoresWarning["kind"]>();

  const codes = rows.map((row) => row.code.trim());
  const seen = new Map<string, number>();
  for (const code of codes) if (code) seen.set(code, (seen.get(code) ?? 0) + 1);

  const planned: Planned[] = [];
  const plannedByCategory = new Map<string, number>();
  rows.forEach((row, index) => {
    const code = codes[index]!;
    const points = parsePoints(row.points);
    if (!code || points === "invalid") {
      errors.add("invalidRow", null, lineOf(index));
      return;
    }
    if (points === "tooManyDecimals") {
      errors.add("tooManyDecimals", null, lineOf(index));
      return;
    }
    if ((seen.get(code) ?? 0) > 1) {
      errors.add("duplicateCode", null, code);
      return;
    }
    const registration = byCode.get(code);
    if (!registration) {
      errors.add("unknownCode", null, code);
      return;
    }
    const inPicked = registration.participations.flatMap((participation) => {
      const match = participation.categoryId
        ? pickedByCategory.get(participation.categoryId)
        : undefined;
      return match ? [{ participation, ...match }] : [];
    });
    if (inPicked.length === 0) {
      warnings.add("notInPickedCategories", null, code);
      return;
    }
    if (inPicked.length > 1) {
      for (const { category } of inPicked) {
        errors.add("inSeveralCategories", category, code);
      }
      return;
    }
    const [{ category, criterion }] = inPicked as [
      (typeof inPicked)[number],
    ];
    if (!isActive(registration)) {
      errors.add("inactive", category, code);
    } else if (notComing.has(registration.id)) {
      errors.add("notComing", category, code);
    } else if (points > criterion.maxPoints) {
      errors.add("aboveMax", category, code);
    } else {
      planned.push({
        registrationId: registration.id,
        criterionId: criterion.id,
        value: points,
      });
      plannedByCategory.set(
        category.id,
        (plannedByCategory.get(category.id) ?? 0) + 1,
      );
    }
  });

  // Participants of a picked category that the file leaves out, turned in or
  // not; those marked „Няма да дойде“ are expected to be missing.
  const codesInFile = new Set(codes.filter(Boolean));
  for (const registration of registrations) {
    if (
      !isActive(registration) ||
      notComing.has(registration.id) ||
      codesInFile.has(registration.code)
    ) {
      continue;
    }
    for (const { category } of picked) {
      if (participationIn(registration, category.id)) {
        warnings.add("missingFromFile", category, registration.code);
      }
    }
  }

  // Planned points that replace automatic points already there.
  const existing = await deps.scoreRepository.listByRegistrationIds(
    planned.map((p) => p.registrationId),
  );
  const replaced = new Set(
    existing
      .filter((score) => score.source !== "jury")
      .map((score) => `${score.registrationId}\u0000${score.criterionId}`),
  );
  const categories: ImportScoresCategorySummary[] = picked.map(
    ({ category, criterion }) => ({
      categoryId: category.id,
      categoryName: category.name,
      criterionName: criterion.name,
      toWrite: plannedByCategory.get(category.id) ?? 0,
      overwrites: planned.filter(
        (p) =>
          p.criterionId === criterion.id &&
          replaced.has(`${p.registrationId}\u0000${p.criterionId}`),
      ).length,
    }),
  );

  const check: ImportScoresCheck = {
    errors: errors.list(),
    warnings: warnings.list(),
    categories,
  };
  if (!write) return check;
  if (check.errors.length > 0) throw new ImportHasErrorsError();

  for (const p of planned) {
    await deps.scoreRepository.replaceAutomaticScore({
      registrationId: p.registrationId,
      criterionId: p.criterionId,
      jurySubject: CSV_IMPORT_SUBJECT,
      value: p.value,
      isFinished: true,
      source: "automatic",
    });
  }
  return { ...check, written: planned.length };
}
