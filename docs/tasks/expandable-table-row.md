# Future refactoring: a shared expandable table row

**Status:** not started. Deliberately left out of the Logto notifications screen.

## Problem

Two backoffice tables show a short row that opens to reveal details:

- the change history (`frontend/src/ui/components/audit/AuditHistory.tsx`)
- the Logto notifications screen in the System module

Each one hand-rolls the same mechanics on the `Table` primitives:

- an `expanded: ReadonlySet<string>` state
- a toggle that adds or removes an id
- a `Fragment` holding the main `TableRow`
- a chevron button carrying `aria-expanded`
- a full-width detail `TableRow` underneath (`colSpan` = column count)
- collapsing every open row when a server-side filter changes

`DataTable` (`ui/components/ui/data-table.tsx`) does not support any of this.

## Proposal

Extract the mechanics into one place and move both screens onto it. Two possible shapes:

- an `ExpandableTableRow` component plus a `useExpandedRows()` hook
- an opt-in `renderDetail` on a lighter table wrapper

Each screen keeps its own columns and detail content. The behaviour must not change: keyboard and `aria-expanded`, and collapsing when filters change.

## Done when

- Neither screen keeps its own `expanded` set or chevron markup.
- Both pages look and behave the same as before.
