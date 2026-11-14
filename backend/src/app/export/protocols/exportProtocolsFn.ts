import ExcelJS from "exceljs";
import { DomainError } from "../../../core";
import { ExportEventNotFoundError } from "../exportEventNotFoundError";
import { fillProtocolTemplate, type FillScope } from "./fillTemplate";
import {
  createProtocolDataSource,
  type ProtocolDataDependencies,
} from "./loadProtocolData";
import type { ProtocolScopeRef } from "./protocolData";
import { analyzeTemplate } from "./templateSheet";

/** The Protocol template cannot be filled; every problem found is in `issues`. */
export class ProtocolTemplateError extends DomainError {
  readonly status = 422 as const;
  constructor(readonly issues: string[]) {
    super("Шаблонът не може да се попълни. Поправете го и опитайте пак.");
  }
}

/** One category + age group asked for, with which of its protocols. */
export interface ProtocolSelection extends ProtocolScopeRef {
  /** „Публично“: the sheet „Публичен“. */
  public: boolean;
  /** „Вътрешно“: „Общ“ and „Жури“ of every juror of the scope. */
  internal: boolean;
}

export interface ExportProtocolsPayload {
  eventId: string;
  /** The .xlsx bytes of the Protocol template chosen for this export. */
  template: Uint8Array;
  /** The text for participants who did not show up. */
  absentText: string;
  /** false leaves the absent out of „Публичен“ and „Общ“; absent means true. */
  includeAbsent?: boolean;
  scopes: ProtocolSelection[];
}

export type ExportProtocolsDependencies = ProtocolDataDependencies & {
  clock?: { now(): Date };
};

export interface ExportProtocolsResult {
  buffer: Uint8Array;
  filename: string;
}

const TIME_ZONE = "Europe/Sofia";

/** Which protocols a file holds; `both` adds no suffix to its name. */
export type ProtocolsKind = "public" | "internal" | "both";

/**
 * `protocols_<event slug>_2026-11-11_21-54.xlsx`, the time in Bulgarian time;
 * `_public` or `_internal` before the extension when the file holds only one kind.
 */
export function protocolsFilename(slug: string, now: Date, kind: ProtocolsKind = "both"): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const safe = slug.replace(/[\\/:*?"<>|\s]+/g, "-");
  const suffix = kind === "both" ? "" : `_${kind}`;
  return `protocols_${safe}_${parts.year}-${parts.month}-${parts.day}_${parts.hour}-${parts.minute}${suffix}.xlsx`;
}

/**
 * Use-case: fills the Protocol template with the results of the chosen
 * categories and age groups (ADR 0015). Throws {@link ProtocolTemplateError}
 * listing every problem of the template at once; no partial file is returned.
 */
export async function exportProtocolsFn(
  payload: ExportProtocolsPayload,
  deps: ExportProtocolsDependencies,
): Promise<ExportProtocolsResult> {
  const event = await deps.eventRepository.get(payload.eventId);
  if (!event) throw new ExportEventNotFoundError(`Състезанието не е намерено: ${payload.eventId}`);

  // One entry per category + age group, with what is wanted of it.
  const selected = new Map<string, ProtocolSelection>();
  for (const scope of payload.scopes) {
    const key = `${scope.categoryId}:${scope.subcategoryId ?? ""}`;
    const known = selected.get(key);
    selected.set(key, {
      ...scope,
      public: scope.public || (known?.public ?? false),
      internal: scope.internal || (known?.internal ?? false),
    });
  }

  const source = createProtocolDataSource(payload.eventId, deps);
  const scopes: FillScope[] = [];
  for (const selection of selected.values()) {
    if (!selection.public && !selection.internal) continue;
    scopes.push({
      data: await source.load(selection),
      public: selection.public,
      internal: selection.internal,
    });
  }

  const template = new ExcelJS.Workbook();
  try {
    await template.xlsx.load(Buffer.from(payload.template) as unknown as ExcelJS.Buffer);
  } catch {
    throw new ProtocolTemplateError(["Файлът не е валиден Excel файл (.xlsx)."]);
  }
  const anyPublic = scopes.some((s) => s.public);
  const anyInternal = scopes.some((s) => s.internal);
  const { analyses, issues } = analyzeTemplate(template, {
    public: anyPublic,
    overall: anyInternal,
    juror: true,
  });
  if (issues.length > 0) throw new ProtocolTemplateError(issues);

  const now = (deps.clock ?? { now: () => new Date() }).now();
  const workbook = fillProtocolTemplate(template, analyses, scopes, {
    absentText: payload.absentText,
    includeAbsent: payload.includeAbsent ?? true,
    now,
  });
  const buffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: new Uint8Array(buffer),
    filename: protocolsFilename(
      event.slug || event.id,
      now,
      anyPublic && anyInternal ? "both" : anyPublic ? "public" : "internal",
    ),
  };
}
