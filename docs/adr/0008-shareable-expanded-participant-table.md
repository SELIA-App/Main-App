# The expanded participant table is configured by its URL

Staff need a spreadsheet-like table over an event's participants: choose and
order columns, search, filter, sort, group with counts, and export exactly what
they see. They also need to pass a table to someone else ("here are the
confirmed students by school") and come back to it. We decided that the whole
configuration lives in **one versioned `expanded` URL parameter**, and that the
table works in the browser over the viewer's own participant list (ADR 0002).
The link carries presentation only, never participant data: opening it runs the
same configuration over the opener's own list.

## Decisions

- **The URL is the saved state.** `expanded` holds `{ v, columns, widths,
  search, filters, sorting, grouping, groupOrder, collapsed, highlight,
  studentsOnly, compared }`. Only what
  differs from the default view is written, so a plain table has a short link.
  Bookmarks, Back/Forward and refresh all work because nothing is kept anywhere
  else. The simple table keeps its own parameters, and closing the expanded
  table brings it back unchanged.
- **A link cannot widen access.** Columns come from the field groups in the
  viewer's own list. Columns, filters and groupings the viewer cannot see are
  dropped. Cancelled registrations are included only for the `admin` group.
  Whatever is dropped or unreadable falls back to the default and is explained
  in a notice. A different `v` restores what is compatible.
- **Cancelled registrations are left out by an ordinary filter.** The table
  starts with the condition „Статус е някое от Потвърдена, В изчакване“.
  Removing or widening it lets cancelled registrations through; they are loaded
  only when the status conditions may admit them. Version 1 links had a
  separate `includeCancelled` switch instead; they are read with that condition
  added unless they included the cancelled registrations.
- **One column catalog** (`frontend/src/ui/lib/participantColumns.ts`). Each
  column has a stable id (links refer to it), its field groups, a type that
  decides its filter operators, and a `value` for filtering, sorting and
  grouping. A column may also show extra display `lines` (e.g. the route under
  „Организиран“). Search and export read these lines; the other operations do
  not. It may also show an `aside` label beside those lines (e.g. the kind of
  guardian). A `rank` can put values ahead of their type's order (e.g. own
  transport last). A `groupBy` lets a column group by a key instead of its value
  (schools by id, so two schools with the same name are not merged). A column
  marked `individual` is expected to differ per participant (names, codes,
  times), so „Оцвети различните“ leaves it out unless the viewer chooses it.
- **„Оцвети различните“ compares within the innermost groups.** It is offered
  only while the table is grouped. Rows are compared by the full text of the
  compared cells (all display lines, not just the value), so two organised
  participants on different buses differ. The most common combination is green,
  every other combination gets a tone of its own, and the cells that differ are
  darker. When no combination is the most common, nothing is green: picking a
  "right" row would be arbitrary. `compared` keeps only the viewer's explicit
  choices, so a column shown later follows the `individual` rule. By default
  only the students are compared; the adults keep no tone and are not counted,
  since a teacher's room or transport is expected to differ. `studentsOnly:
  false` compares everyone. Highlighting is on screen only; exports leave it
  out.
- **Everything runs in the browser.** The list endpoint already returns the
  whole event, so filtering, sorting, grouping and totals run client-side. No
  query endpoint was added.
- **Export is what is shown.** CSV is written in the browser. For Excel, the SPA
  posts the table it laid out (columns, rows, group headings with counts and
  totals) to `POST /events/:eventId/export/participant-table`. The server checks
  the same permissions as the list and only renders the table with `exceljs`.
  It adds no data, so the workbook cannot hold a field outside the viewer's
  groups.
- **Prepared views are code.** The „Изгледи“ menu offers the default view and a
  few views written as `ExpandedTableConfig` in `EXPANDED_TABLE_VIEWS`. Opening
  one replaces the configuration but keeps the viewer's column widths. A view
  grouped by a column the viewer cannot see is not offered.

## Considered Options

- **Saved views stored on the server** (personal or shared per event): rejected
  for now. They need a table, endpoints, a permission and a UI to manage them,
  while links and the prepared views cover the current need. Revisit if the
  desks need views of their own.
- **Server-side filtering and paging**: rejected. Events are small enough to
  send whole, and the list already varies per caller (ADR 0002). A second query
  language would have to repeat those permission rules.
- **Keeping the configuration in `localStorage`**: rejected. It cannot be shared,
  it is lost in another browser, and it would disagree with the URL.

## Consequences

- Column ids and the config shape are a compatibility contract with saved
  links. Renaming an id or changing the shape needs a `v` bump and a reader for
  the old form.
- A configuration that is too large for a URL is not supported; the filter depth
  and search length are capped.
- A new column only needs a catalog entry; it then appears in the picker,
  filters, grouping (if `groupable`) and exports.
