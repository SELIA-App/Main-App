# All participations live in one table, the main one included

Status: accepted. The old columns on `registrations` stay until a separately
approved migration drops them.

A person can compete in more than one category, each with its own ranking and
possibly its own Participant group, and may be in different groups in different
categories (at most one per category). We decided that every registration has a
list of participations stored in one table. Exactly one is the main
participation: it is always first, and its category may be empty (a non-student,
or a substitute before completion). Any number of additional participations
follow. Category, division (subcategory), Participant group, label, turn-in
(when and by whom) and the written-certificate mark live on the participation,
not on the registration. Screens that show a person's category keep showing the
main one.

## Considered Options

- **Main category stays on the registration, a new table only for additional
  ones:** rejected. There would be two sources of a person's categories, and
  each of the ~10 scoring readers (board, ranking, Top-N, turn-in, certificates,
  exports and so on) could silently miss one of them.
- **A second registration per extra category:** rejected. One person is one
  registration per event.
- **A separate turn-in table:** rejected. Turn-in is one-to-one with a
  participation, and the history of changes is already in the audit log.

## Consequences

- Scores stay per registration and criterion and need no change, because a
  criterion belongs to exactly one category.
- Removing a participation must delete its category's scores in the same
  transaction.
- A data migration moves the existing values into participations. The old
  columns on the registration are dropped only in a later, separately approved
  migration.
- Changes to participations must feed the common change detection used by the
  live desks.
- Non-students have a participation certificate on their empty main record. A
  category they compete in gives a second certificate, in that category's tab.
