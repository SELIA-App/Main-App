// ---- Protocol export (Excel template filled with the results) ----

/** One exportable scope (a category, or a category's age group) with what to warn about. */
export interface ProtocolScopeWarnings {
  categoryId: string;
  subcategoryId: string | null;
  categoryName: string;
  subcategoryName: string | null;
  participantCount: number;
  pendingCount: number;
  unfinishedDraftCount: number;
  noCurrentPhaseWithTopN: boolean;
}

export interface ProtocolExportScope {
  categoryId: string;
  subcategoryId: string | null;
  public: boolean;
  internal: boolean;
}

export interface ProtocolExportOptions {
  /** false leaves the absent out of „Публичен“ and „Общ“. */
  includeAbsent: boolean;
  absentText: string;
  scopes: ProtocolExportScope[];
}

/** The filled workbook and the name the server gave it. */
export interface ProtocolFile {
  blob: Blob;
  filename: string;
}
