# Future feature: configurable scoring exports (protocols, final ranking)

**Status:** not started. Split out of the scoring-feedback work (`feat/grading-feedback`).

## Problem

Each contest needs its own protocols (per phase, per category) and its own final
ranking document, and their formats differ slightly from contest to contest.
Today there is one fixed CSV on the Класиране page.

## Wanted

- **Choose the columns:** an export is a chosen set of columns, picked per export
  rather than hard-coded per contest. Examples: place, name, city, school, grade,
  per-criterion averages, phase totals, total.
- **PDF directly**, ready to print or sign, as well as CSV.
- **Protocols and the final ranking** both come from the same mechanism.

## Open questions

- Should a column set be saved and reused (per event type or per event), or
  picked each time?
- Which real protocol samples (languages, IT, SPRING) set the first presets?
- Who may export which protocol (jury for their own categories, or Coordinator
  and admin only)?
- What should the PDF look like: header, logo, signature lines for the jury?
