# Future feature: Participant groups in scoring

**Status:** in progress on `feat/scoring-not-coming`. Done: the category setting
(kind, max size, forming deadline), the membership rules on „Групи участници“,
turn-in, the scoring board with the members' side panel, scoring and the ranking
(with its CSV). Next: awards and the participant export by group; later, forming
in the Portal with the new forming screen, and the Git Gate endpoints. Split out of the scoring-feedback work (`feat/grading-feedback`).
It is needed for some contests (for example a programming one); others do not use it.

## Problem

In a group category, every participant in the same Participant group must get the same scores
and place. Today a participant group (`participant_groups`,
`registrations.participant_group_id`) exists only as a label:

- automatic scores sent per group external id are copied to each turned-in member
  (`ingestExternalScoresFn`)
- turn-in, the Табло board, jury scoring, ranking, awards and certificates all work
  on individual participants, so members of one group are scored and ranked
  separately, and their scores can differ.

## Decisions so far

- **A category is individual or group, never both.** One setting on the category,
  „Състав“, with three values:
  - individual
  - group, formed by the jury
  - group, formed by the participants (later: needs forming in the Portal)
- **Participant groups are only formed by hand**, by the jury or by the participants,
  depending on that setting. Git Gate and Excel no longer create groups.
- **The group's scores are copied to every member**, in one transaction, so
  everything that reads scores per participant keeps working.
- **A group's members are fixed once it has turned in**, except for the scoring
  admin after the forming deadline (below). Otherwise its turn-in is cleared first,
  which is possible only while it has no scores.
- **No one is turned in or scored without a group** in a group category; they are
  shown first, marked „Без група“.
- **Certificates stay personal**, one per member.
- **Members may come from different subcategories**; nothing forbids it. In a group
  category subcategories do not split groups: a group is ranked in the whole
  category, and a juror assigned to a subcategory scores the groups with at least
  one member in it.
- **A group category has category-level criteria and settings only** (no
  subcategory criteria, point step, examiners or Top-N); it can become a group
  category only while it has none.
- **Top-N and Duplicates count groups** in a group category: „top 10“ is ten
  groups (and those tied with the tenth), and members of one group are never
  Duplicates of each other.
- **The kind and the max group size are set in Оценяване → Настройка** (scoring
  admin). The kind cannot change once anything in the category is turned in.
- **A group with a member marked „Няма да дойде“ cannot be scored**; it carries a
  yellow triangle explaining why.
- **Every group has its own unique id**, which Git Gate can use; endpoints for Git
  Gate to read the groups come later.
- **Existing `git_gate` / `excel` groups stay** as ordinary groups staff can edit.
- **„Няма да дойде“ and groups:** someone marked „Няма да дойде“ cannot be put
  into a group (409, greyed out in the picker). If they are marked later, they stay
  in it: the group is tinted with a yellow triangle explaining why, and the member
  shows „Няма да дойде“ when the group is opened.
- **Max group size** is set per category.
- **Closing group forming:** a date and time per category (Sofia time, set in
  Оценяване → Настройка) until which groups can be formed and changed: by the
  scoring admin and the coordinator, later by the participants too, never the
  members of a group that has turned in. After it only the scoring admin changes
  groups, any group at any time, so a member marked „Няма да дойде“ can be taken
  out and the group scored. Without a deadline the rules before it apply.
- **Changing a scored group:** an added member gets a copy of the group's scores,
  a removed one loses theirs and is „Без група“ again; all in one transaction.
- **The members' side panel** opens from the group's name on the scoring board,
  for everyone who sees the board: name, code, subcategory and marks.
- **One screen for forming groups:** it lists the participants without a group
  next to the groups, and people can be moved between groups there. Built for
  the fewest clicks: a juror picks 5 people and puts them into one group in a
  single action.
- **The Participant group is the unit** for turn-in (one row and one tick per group,
  members listed under it), the Табло board, jury scoring (one score per juror for
  the group), Duplicates, ranking and the export.
- **Scoring board in a group category:** one row per group (name, member count);
  „Оцени“ opens one form for the group and a juror's „Предал“ marks the whole
  group; sort, filters and Duplicates work on groups. The arrow still opens each
  juror's scores for the admin; the members, with their marks („Няма да дойде“,
  „Не е пристигнал“), open in a side panel.
- **Ranking in a group category:** one place per group, its name with the members
  under it.
- **Turn-in:** a group with a member marked „Няма да дойде“ cannot turn in either;
  the tick is disabled and the triangle says why.
- **The forming screen** below comes with forming in the Portal; for now the
  current „Групи участници“ screen only gets the rules (max size, fixed members,
  no „Няма да дойде“, the triangle).
- **Награждаване (awards) screen:** a group is one awardee: its name with the
  members listed expanded under it, by name, so they can be called up one by one.
  „Разбъркай“, „Първите 10“ and Top-N treat the group as one unit and one place.
  A group category has no divisions, so there is no subcategory choice. A group
  awaiting a fix is left out, and one warning names such groups. Duplicates are
  tinted as on the ranking, counted per group.
- **Name:** Participant group everywhere: domain, code (`participant_group`)
  and UI („Група“). Not „Team“/„Отбор“ (see GLOSSARY.md).

## Open questions

- Git Gate: which endpoints it reads the groups from, and whether it sends scores
  by the group's id instead of `participantGroupExternalId` (later, not now).
- Is there a minimum group size?
- How groups look in the PDF rankings (comes with those, not now).
