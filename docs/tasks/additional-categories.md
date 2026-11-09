# Future feature: Additional categories

**Status:** in progress on `feat/scoring-not-coming`. Builds on
[Participant groups](participant-groups.md) and ADR 0014
(`docs/adr/0014-all-participations-in-one-table.md`). The phases of scoring are
described in [selia-scoring-phases.md](../selia-scoring-phases.md).

## Terms

- **Main category:** the category a person registers in. Exactly one per
  registration; it may be empty (non-students, or a substitute before
  completion).
- **Additional category:** a separate competition with its own criteria, jury
  and ranking. It is added on site by Админ оценяване, Админ събития or
  Координатор, and is not offered at registration.
- **Group category and Participant group:** as in the participant-groups doc.
  Groups are formed only by Админ оценяване and Координатор, after the jury
  says the split.
- **Division:** today's subcategory. A separate ranking inside a category,
  assigned automatically by grade.
- **Label** („Етикет“): chosen at registration, one per person when the category
  has labels, and then required. It is shown and filterable to help the jury
  form groups; it has no effect on ranking. Example: game-dev, where
  participants come for design or for concept, and the jury forms teams of up
  to 5 across both labels.

## Decisions

- **Participations are stored in one table**, the main one included (ADR 0014).
- **Category settings:**
  - „Само допълнителна“: never offered or accepted as a main category. Enforced
    on the server, at the registration form, „Добави участник“, Registry
    completion and substitution, and participant edit.
  - Hide from public data.
  - Who may join, by role; optionally requiring another category (for example
    Групов рецитал requires Рецитал).
- **Anecdote:** for now two categories, „Анекдот – ученици“ and „Анекдот –
  учители и директори“, separated by the role rule. Parents, chaperones and
  drivers may be allowed later by a setting.
- **„Няма да дойде“** applies to all of a person's participations. A group with
  a member marked so keeps the existing yellow warning triangle. On the ranking
  it leaves the places and appears in a „Чакат оправяне“ block with the same
  triangle, still counting for Top-N. The PDF and awards warn.
- **Equal totals:** same as for individuals, marked as Duplicates with colour.
  There is no separate handling for groups.
- **Substitution** copies nothing the newcomer may not want (category,
  additional participations, group). Someone who has turned in anything cannot
  be substituted until the turn-in is removed. A group not yet turned in
  continues one short, and the substitute may be added.
- **Changing someone's main category** is done by an admin or coordinator. The
  attempt shows all the person's participations, and that person decides for
  each.
- **Certificates** are marked per participation; „Ръкописен“ is removed.
  - „Не ученици“ lists only participation certificates, one row per non-student.
  - A non-student's certificate for a category appears in that category's tab,
    with its ranking.
  - „Всички“ shows all category participations, not the participation
    certificates of „Не ученици“.
- **Copying a scoring setup between events** must carry the new settings.
- **Live desks** use one shared check of what changed, across all relevant
  tables. The separate endpoints stay because permissions and payloads differ.
- **Public statistics:**
  - All additional categories are hidden by default; a non-hidden one shows its
    own count.
  - Each person counts once in the total.
  - Divisions are shown like grade groups.
  - Teachers and directors count only in that category's number, not in the
    competitors' total.
- **Visibility of additional categories:**
  - On the participant card and as a column in Участници, filterable.
  - On the participant's or leader's profile once added.
  - At Registry and the accommodation participants desk, in the category
    column: the main category with a small „+n“ chip (n = number of additional
    categories, none when 0). Hover or tap lists all the person's categories,
    main first. A person with only additional ones shows „—“ with the chip.
    These screens read them from the participant list, so changes to
    additional categories appear on the next full reload, not in the live
    polling.
  - Not at coaches, badges or printed lists.
  - Internal statistics have a separate line for each additional category.
  - The export has one column listing them all.
- **Awards:**
  - Groups are shown expanded, with names underneath.
  - Shuffle keeps groups together.
  - Each group is one place for "first 10" and Top.
  - Awards are per division, picked from a dropdown: a division has its own
    ranking, so there is no list for the whole category.
  - Additional categories are announced after the main ones.
  - A person awarded in two categories comes up for both.
- **Ranking:** an additional category has no effect on the main one. A category
  with divisions ranks by division only. Labels are not shown on the ranking.

## Stages

Stages 0–6 and the awards are built. Not yet seen in a browser or run against
real data. What remains: PDF, and the migration that drops the old columns.

0. Fixes.
1. Participations table and migration, no visible change.
2. Category settings, copying, adding participations, the change-category
   dialog.
3. Scoring by participation: turn-in, board, groups, ranking, Top-N,
   „Чакат оправяне“.
4. Labels.
5. Certificates.
6. Visibility and public statistics.
7. Awards, then PDF.

## Deferred

- School column in the PDF ranking.
- Dividing group categories by grade.
- Divisions by role.
- Preventing criteria of an additional category from being tied to a phase; for
  now they are set without a phase, by hand.
