# A Participant group's scores are copied to every member

Superseded in part by ADR 0014: a person's group now lives on their
participation, so a person can be in different groups in different categories.

In a group category each Juror scores the group once, and every member must
end up with the same scores and the same place. We decided to keep scores
stored per registration, as they are now, and to write the group's scores to
every member in one transaction, instead of storing one score for the group.
Ranking, Top-N qualification, certificates (which stay personal) and the
exports already read scores per participant, and automatic scores sent per
group are already copied this way (`ingestExternalScoresFn`). What changes is
that the board, turn-in and ranking show one row per group, and the writes
fan out.

The copies stay equal because membership is guarded. In a group category
no one without a group is turned in or scored. A group that has turned in keeps
its members until its category's forming deadline. After the deadline only
the scoring admin changes groups. When they do, an added member gets a copy of
the group's scores and a removed one loses theirs, in the same transaction.
A group with a member marked Not coming can neither turn in nor be scored until
that member is taken out or the mark is undone.

## Considered Options

- **One score per group, stored on the group:** rejected for now. It is the
  cleaner model, but every reader of scores per participant (ranking,
  qualification, certificates, exports, the CSV import, Git Gate) would have to
  learn about groups at once.

## Consequences

- A write for a group touches as many rows as it has members; it runs in one
  unit of work.
- The guards on membership are what keep the copies equal. A path that
  changes a participation's `participant_group_id` around them would let
  members' scores differ. Scores are copied and removed only for the criteria of
  the group's own category, so a person's other participations stay as they are.
