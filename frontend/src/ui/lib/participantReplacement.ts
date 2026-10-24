/**
 * Utilities for on-the-spot participant replacements recorded in `logistics.note`.
 * Allows bus stewards and desk staff to mark a registered participant as replaced
 * by a new attendee without full account creation during time-critical boarding.
 */

export interface ReplacementInfo {
  replacementName: string;
  replacementPhone?: string;
  extraNote?: string;
}

const REPLACEMENT_PREFIX = "[Заменен на терен]:";

/**
 * Extracts replacement attendee details from a staff note, if present.
 */
export function parseReplacementFromNote(
  note: string | null | undefined,
): ReplacementInfo | null {
  if (!note) return null;

  // 1. Strict format: [Заменен на терен]: <name> (тел. <phone>) | <extra>
  const strictRegex =
    /\[Заменен на терен\]:\s*([^(|\n]+?)(?:\s*\(тел\.?\s*([^)]+)\))?(?:\s*\|\s*([^\n]+))?(?:\s*$|\s*\n)/i;
  const match = note.match(strictRegex);
  if (match) {
    const replacementName = match[1]?.trim();
    if (!replacementName) return null;
    return {
      replacementName,
      replacementPhone: match[2]?.trim() || undefined,
      extraNote: match[3]?.trim() || undefined,
    };
  }

  // 2. Loose fallback: Заменен(а)? от: <name> (тел. <phone>)
  const looseRegex =
    /заменен(?:а)?(?:\s+на\s+терен)?\s+от:\s*([^(|\n]+?)(?:\s*\(?тел\.?\s*([^)\n]+)\)?)?/i;
  const looseMatch = note.match(looseRegex);
  if (looseMatch) {
    const replacementName = looseMatch[1]?.trim();
    if (!replacementName) return null;
    return {
      replacementName,
      replacementPhone: looseMatch[2]?.trim() || undefined,
    };
  }

  return null;
}

/**
 * Strips the replacement tag from a note, preserving any other notes.
 */
export function stripReplacementFromNote(
  note: string | null | undefined,
): string | null {
  if (!note) return null;
  const cleaned = note
    .replace(
      /\[Заменен на терен\]:\s*[^(|\n]+?(?:\s*\(тел\.?\s*[^)]+\))?(?:\s*\|\s*[^\n]+)?(?:\s*\n|$)/gi,
      "",
    )
    .replace(
      /заменен(?:а)?(?:\s+на\s+терен)?\s+от:\s*[^(|\n]+?(?:\s*\(?тел\.?\s*[^)\n]+\)?)?(?:\s*\n|$)/gi,
      "",
    )
    .trim();

  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Creates or updates a replacement tag inside the staff note.
 */
export function formatReplacementNote(
  replacementName: string,
  replacementPhone?: string,
  extraNote?: string,
  existingNote?: string | null,
): string {
  const otherNotes = stripReplacementFromNote(existingNote);

  let tag = `${REPLACEMENT_PREFIX} ${replacementName.trim()}`;
  if (replacementPhone?.trim()) {
    tag += ` (тел. ${replacementPhone.trim()})`;
  }
  if (extraNote?.trim()) {
    tag += ` | ${extraNote.trim()}`;
  }

  if (otherNotes) {
    return `${otherNotes}\n${tag}`;
  }
  return tag;
}

/**
 * Strips machine brackets (`[ref:...;bus:...;group:...]`) from substitution cancellation metadata
 * for human-readable UI tooltips and badges.
 */
export function formatCancellationTooltip(
  reason: string | null | undefined,
): string {
  if (!reason) return "Заменен участник";
  const stripped = reason.replace(/\s*\[ref:[^\]]+\]/, "").trim();
  return stripped || "Заменен участник";
}

