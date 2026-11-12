# Scoring protocols exported from a per-export Excel template

**Status:** implemented on the branch; not yet checked in a browser or in Excel. Branch `feat/scoring-protocols`.
Replaces the fixed CSV on the „Класиране“ page.

## Problem

Each contest prints its own protocols (A4, landscape) for every category and
age group: a public ranking with the contest's own header (background, logo,
names, links, phones), a protocol with the average of all jurors, and one per
juror, each with signature lines. The headers differ from contest to contest
and are formatted, so they cannot be built in code. Today there is only a
CSV with participant codes and no names.

## Decisions

### The template

- The organizer uploads an `.xlsx` template **with every export**; the system
  does not keep it. The dialog offers „Свали примерен шаблон“.
- The template has three sheets:

  | Sheet | One per | Contents |
  |---|---|---|
  | „Публичен“ | category + age group | big header, small header, ranking |
  | „Общ“ | category + age group | averages of all jurors, every juror signs |
  | „Жури“ | juror of the category + age group (see below) | that juror's points only, only they sign |

- Everything around the table is copied as it is: cell values and rich text,
  fills, merges, row heights and column widths, hyperlinks, pictures anchored
  to cells, page setup and print options. Text boxes, shapes, WordArt and
  pictures in the page header/footer are lost (ExcelJS does not carry them),
  and Excel never prints a sheet background picture. Checked on a real
  header: logo (one-cell anchor), dark fill, rich text, merges, sizes,
  landscape, fit to one page wide, horizontal centring and printed gridlines
  all survive a cell-by-cell copy into a new workbook (XML inspected, not yet
  opened in Excel).
- A picture is added to the output workbook once and reused on every sheet.
- No paper size in the template → A4. The orientation is the template's.

### Markers

Markers are Bulgarian, case- and whitespace-insensitive, and may sit inside
text („Категория: {{категория}}“), keeping that text's run formatting. A cell
holding only a numeric marker becomes a number formatted `0.00`.

| Where | Marker | Публичен | Общ | Жури |
|---|---|---|---|---|
| Header | `{{категория}}`, `{{възрастова група}}` | ✓ | ✓ | ✓ |
| Footer / header | `{{име на журито}}` | — | — | ✓ |
| Signatures | `{{имена на журитата}}` | — | ✓ | — |
| Signatures | `{{име на журито}}` | — | — | ✓ |
| Criterion column | `{{име на критерия}}`, `{{максимални точки на критерия}}` | ✓ | ✓ | ✓ |
| Criterion column | `{{средни точки по критерия}}` | ✓ | ✓ | — |
| Criterion column | `{{точки на журито по критерия}}` | — | — | ✓ |
| Participant | `{{място в класирането}}`, `{{номер на участника}}` (the registration code, without the „#“; text), `{{три имена}}`, `{{три имена със съкратено бащино}}`, `{{училище}}`, `{{кратко име на училището}}` (falls back to the full name), `{{населено място на училището}}`, `{{населено място на участника}}`, `{{клас}}`, `{{група участници}}` | ✓ | ✓ | ✓ |
| Totals | `{{среден сбор от журитата}}`, `{{точки от автоматичните критерии}}`, `{{общ резултат}}` | ✓ | ✓ | — |
| Totals | `{{резултат на журито}}` | — | — | ✓ |

- **The sample row** (the one with participant markers) is repeated for every
  participant with its own formatting.
- **A column with a criterion marker** is repeated for every non-automatic
  criterion, ordered by phase, then by position; the name and max points sit
  above the points in the same column („{{име на критерия}} (макс.
  {{максимални точки на критерия}})“).
- **Signatures** are rows under the table written in the template („Оценил:“,
  an empty row to sign on, a row with the juror's name: `{{имена на журитата}}`
  in „Общ“, as it lists them all, `{{име на журито}}` in „Жури“; one put on
  the other sheet is a template problem that names the right one). In „Общ“ the row
  with `{{имена на журитата}}` and the row right above it (the sign-on line) are a
  block repeated for every juror, alphabetically; in „Жури“ they are filled
  once. The template chooses the direction: the table's columns are those of
  the sample row that hold a value or a border; if the name cell (one cell or a
  merge) does not cover all of them, jurors go side by side (juror 1 in the
  name cell's place, the next one to its right, and so on; the sign-on cell
  above is copied with it, style and merges), and when the next block would pass
  the table's last column a new pair of rows starts below, from the name cell's
  column. Text left of the name cell („Оценил:“) stays once, in the first pair;
  a merge beside the name cell where the next jurors go is dropped, so it
  cannot hide them.
  If the name cell covers the whole table width, the block repeats downwards.
  Column widths are never changed. Below the table there are no criteria, so a
  name cell (or any text) in the criterion column is written once, not once
  per criterion; side by side, each juror then takes one column. `{{име на журито}}` in the
  page header or footer is allowed only on „Жури“ (filled with that juror);
  on „Общ“ it is a template problem, as there are many jurors there.
- The juror's name is their profile name, else their username.
- **Every juror of the scope is listed**, even with nothing finished (an empty
  table on „Жури“, a signature in „Общ“), to help debugging. The jurors of a
  category + age group are those with a jury assignment for the category whose
  age group is not set or is this one (any phase), plus anyone who has jury
  scores there without such an assignment. For a group category: the category's
  assignments. Alphabetical by name, else username.
- **An unknown marker, a marker on the wrong sheet, or a missing sheet** that
  the selection needs stops the export with every problem listed at once; no
  partial file is downloaded.

### Who is listed, and how

- **Places are 1, 1, 3** (standard competition ranking) — everywhere, see
  below. In a group category places count groups, not members; every member is
  on their own row with the group's place.
- **Equal places are one merged cell** in the place column, on every sheet,
  also across a group's members.
- **Not qualified for a Top-N phase** are ranked after the qualified, places
  continuing; for them only the criteria of the phases they took part in are
  required.
- **„В очакване“**: on „Публичен“ and „Общ“ among the ranked by their current
  total (on an equal total after the ranked), no place, the row light yellow
  with a note on its first cell saying why (jurors finished of those needed,
  automatic points missing, or a group member marked „Няма да дойде“). The
  dialog warns how many there are per category + age group.
- **„Не се явил“**: active registrations in the category + age group that have
  not turned in or are marked „Няма да дойде“. On „Публичен“ and „Общ“, under
  the ranked, empty place, the text in one merged cell across all point
  columns. The text defaults to „не се явил“ and is editable on every export.
- **„Жури“ sheet**: always required in the template, also for a
  public-only export („Общ“ is only needed with „Вътрешно“). Only the participants that juror finished; place by that
  juror's own result (1, 1, 3); drafts not finished are left out and counted in
  the warning.
- The export warns when the event has no current phase while the category has a
  Top-N phase (the qualification only applies while the current phase is that
  phase or later).

### Dialog, file and access

- „Експорт на протоколи“ on „Класиране“ replaces the CSV. Scoring admin and
  Coordinator only; jurors cannot export.
- The dialog: the template file, the „не се явил“ text, and a tree of
  categories. A category row has a tri-state checkbox and expands to „Публично“
  and „Вътрешно“ per age group (directly, when the category has none). Above the
  tree, „Избери всички“ / „Махни всички“ on the left and the tri-state boxes
  „Публични“ and „Вътрешни“ on the right tick or clear everything, or that
  kind, in every category + age group at once. While „Експорт“ cannot be
  pressed, hovering it says what is missing.
  „Вътрешно“ is „Общ“ plus every „Жури“ sheet. Everything is checked and
  collapsed at first; a category + age group with no participants is disabled
  with „Няма участници“.
- One file, sheets grouped by category + age group: „Публичен“, „Общ“, then the
  jurors alphabetically; sheet names shortened to Excel's 31 characters.
- File name: `protocols_<event slug>_2026-11-11_21-54.xlsx`, ISO date and
  time in Bulgarian time, so the files sort by when they were made.
  A file with only „Публично“ ends in `_public`, with only „Вътрешно“ in
  `_internal` (`…_21-54_public.xlsx`); with both, no suffix.

## Changes around it

- **Places 1, 1, 3 everywhere**, replacing the dense ranking in
  `computeCategoryResults`: the screens, awards (default first 10 places) and
  certificates. Top-N is unaffected — its cutoff is by total.
- **Not qualified are ranked** (see above): eligibility today requires every
  jury criterion of the scope, so they stay „В очакване“ forever.
- **Points are shown with two decimals everywhere** they are displayed (ranking,
  scoring board, juror screen, awards, protocols). Input fields keep what the
  juror types. `formatPoints` (`frontend/src/ui/lib/scoringBoard.ts`) shows one
  decimal today. Totals are already rounded to two decimals before they are
  compared. To record in an ADR and in `CLAUDE.md`.
- **Criterion names unique per category + age group**, across phases: a unique
  index on `(event_id, category_id, subcategory_id, lower(btrim(name)))` with
  `NULLS NOT DISTINCT`. A check query on the existing data found no duplicates.

## Recorded

- Terms in `GLOSSARY.md`: Points, Pending result, Place, Top-N, Absent,
  Protocol, Protocol template, Marker; Subcategory is „Възрастова група“ in the
  UI.
- ADR 0015 (template chosen on every export), ADR 0016 (places skip after a
  tie; those not qualified are placed), ADR 0017 (points with two decimals).
- The two-decimals and 1, 1, 3 rule in `CLAUDE.md`. Steps 2 and 4 implement it.

## Order of work

Each step is its own commit; each updates the docs it makes stale.

1. ~~Screens say „Възрастова група“, not „Подкатегория“; glossary.~~ Done.
2. ~~**Two decimals for points.** `formatPoints` in
   `frontend/src/ui/lib/scoringBoard.ts` (now one decimal) → two; the other
   helper at the end of that file (`maximumFractionDigits: 2`) and every screen
   that formats points itself go through it. Inputs (`ScoreParticipantSheet`,
   `CorrectJurorScoresSheet`, `toFixed(1)`) stay as typed.~~ Done.
3. ~~**Unique criterion names.** A unique index on `criteria` over
   `(event_id, category_id, subcategory_id, lower(btrim(name)))`,
   `NULLS NOT DISTINCT` (Postgres 15+), in `backend/src/infrastructure/db/schema.ts`
   and a drizzle migration. Saving a duplicate name gets a `DomainError` (409)
   with a Bulgarian message instead of a 500.~~ Done.
4. ~~**Places and those not qualified.** In
   `backend/src/app/scoring/computeCategoryResults.ts`: places skip after a tie,
   counted per group (`groupOf`); a participant outside the frozen Top-N
   (`rankingRegistrationIds`) needs only the criteria of the phases before the
   Top-N phase and null-phase ones, and is placed after the qualified. Callers
   to check: `getCategoryResultsFn.ts`, `topNQualification.ts`,
   `listParticipantsFn.ts` (certificates), and in the SPA `awards.ts`
   (`DEFAULT_AWARD_PLACES`), `certificateLines.ts`, `RankingPage.tsx`
   (`orderParticipants`). Docs: the Top-N paragraph and results rules in
   `backend/docs/architecture.md`; the rules comment at the top of
   `computeCategoryResults.ts`.~~ Done.
5. ~~**Filling the template** in `backend/src/app/export/` with ExcelJS:
   reading the three sheets, validating markers, copying sheets cell by cell
   (values and rich text, styles, merges, heights, widths, pictures once per
   workbook, page setup, print options), repeating the sample row, criterion
   columns and signature rows, merging equal places and the „не се явил“ cells.
   Data: results per scope (`getCategoryResultsFn`), each juror's finished
   scores, profiles (names), schools (full and short name, settlement), juror
   names (as `listJudgesFn`). Tests on a made-up template with a made-up logo —
   never a real contest's.~~ Done.
6. ~~**The route**: `POST` with the template as multipart form data and the
   selection, returning the file; `requireAnyScope("scoring:admin",
   "scoring:coordinator")`; validation errors listed in the standard
   `{ message, issues }`; `describeRoute(...)`; then `bun run gen:api-types`.
   A read route for the dialog's warnings (pending results, unfinished drafts,
   no current phase with a Top-N phase, scopes without participants) if they
   are not already in the results. Docs: `backend/docs/architecture.md`, the
   scope table and access tiers in `backend/docs/logto-setup.md`.~~ Done.
7. ~~**The dialog and the button** „Експорт на протоколи“ on „Класиране“; the CSV
   export in `RankingPage.tsx` goes. A sample template to download
   („Свали примерен шаблон“), with every marker and a placeholder logo.~~ Done.
8. ~~**Guide article** in `frontend/content/guides/scoring/`: preparing a
   template, the markers and what each gives, what is lost on copy, the
   warnings. Ordinary staff wording, labels as on screen.~~ Done.
