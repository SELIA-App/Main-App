# Scoring protocols exported from a per-export Excel template

**Status:** designed, not started. Branch `feat/scoring-protocols`.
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
  | „Жури“ | juror with finished scores in the category + age group | that juror's points only, only they sign |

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
| Header / signatures | `{{име на журито}}` | — | ✓ | ✓ |
| Criterion column | `{{име на критерия}}`, `{{максимални точки на критерия}}` | ✓ | ✓ | ✓ |
| Criterion column | `{{средни точки по критерия}}` | ✓ | ✓ | — |
| Criterion column | `{{точки на журито по критерия}}` | — | — | ✓ |
| Participant | `{{място в класирането}}`, `{{три имена}}`, `{{три имена със съкратено бащино}}`, `{{училище}}`, `{{кратко име на училището}}` (falls back to the full name), `{{населено място на училището}}`, `{{населено място на участника}}`, `{{клас}}`, `{{група участници}}` | ✓ | ✓ | ✓ |
| Totals | `{{среден сбор от журитата}}`, `{{точки от автоматичните критерии}}`, `{{общ резултат}}` | ✓ | ✓ | — |
| Totals | `{{резултат на журито}}` | — | — | ✓ |

- **The sample row** (the one with participant markers) is repeated for every
  participant with its own formatting.
- **A column with a criterion marker** is repeated for every non-automatic
  criterion, ordered by phase, then by position; the name and max points sit
  above the points in the same column („{{име на критерия}} (макс.
  {{максимални точки на критерия}})“).
- **Signatures** are rows under the table written in the template („Оценил:“,
  an empty row to sign on, a row with `{{име на журито}}`). In „Общ“ the row
  with `{{име на журито}}` and the row right above it repeat for every juror,
  alphabetically; in „Жури“ they are filled once. `{{име на журито}}` in the
  page footer is filled too, never repeated.
- The juror's name is their profile name, else their username.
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
- **„В очакване“**: left out of „Публичен“; in „Общ“ after the ranked, no place,
  current points. The dialog warns how many there are per category + age group.
- **„Не се явил“**: active registrations in the category + age group that have
  not turned in or are marked „Няма да дойде“. On „Публичен“ and „Общ“, under
  the ranked, empty place, the text in one merged cell across all point
  columns. The text defaults to „не се явил“ and is editable on every export.
- **„Жури“ sheet**: only the participants that juror finished; place by that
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
  and „Вътрешно“ per age group (directly, when the category has none).
  „Вътрешно“ is „Общ“ plus every „Жури“ sheet. Everything is checked and
  collapsed at first; a category + age group with no participants is disabled
  with „Няма участници“.
- One file, sheets grouped by category + age group: „Публичен“, „Общ“, then the
  jurors alphabetically; sheet names shortened to Excel's 31 characters.
- File name: `протоколи-<event short name>-2026-11-11_21-54.xlsx`, ISO date and
  time in Bulgarian time, so the files sort by when they were made.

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

## Order of work

1. ~~Screens say „Възрастова група“, not „Подкатегория“; glossary.~~ Done.
2. Two decimals for points; ADR; rule in `CLAUDE.md`.
3. Unique criterion names (migration).
4. Places 1, 1, 3 and ranking of those not qualified.
5. Filling the template in the backend, tested on a made-up template (not a
   real contest's logo).
6. The route and its docs (`architecture.md`, `logto-setup.md`, OpenAPI).
7. The dialog and the button on „Класиране“; the CSV goes.
8. Guide article in Ръководство (template, markers, what is lost, warnings);
   glossary („Протокол“, „Шаблон за протоколи“); ADRs for the per-export
   template and for 1, 1, 3.
