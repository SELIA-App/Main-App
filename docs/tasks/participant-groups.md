# Future feature: Participant groups in scoring

**Status:** not started. Split out of the scoring-feedback work (`feat/grading-feedback`).
It is needed for the IT contest; SPRING and the language contests do not use it.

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
  - group, formed by the participants
- **Participant groups are only formed by hand**, by the jury or by the participants,
  depending on that setting. Git Gate and Excel do not create groups.
- **Max group size** is set per category.
- **Closing group forming:** a button stops participants from forming or changing
  groups. After that only staff can change them.
- **One screen for forming groups:** it lists the participants without a group
  next to the groups, and people can be moved between groups there. Built for
  the fewest clicks: a juror picks 5 people and puts them into one group in a
  single action.
- **The Participant group is the unit** for turn-in, the Табло board, jury scoring (one score
  per juror for the group), Duplicates, ranking, certificates and the export.
- **Награждаване (awards) screen:** a group is shown collapsed under its name and
  opens to list its members by name, so they can be called up one by one.
- **Name:** Participant group everywhere: domain, code (`participant_group`)
  and UI („Група“). Not „Team“/„Отбор“ (see GLOSSARY.md).

## Open questions

- Git Gate sends automatic scores by `participantGroupExternalId`. Once groups are
  formed by hand, how is a group matched to its Git Gate repo/id?
- What happens to existing `git_gate` / `excel` participant groups?
- Can a group change after it has turned in or been scored?
- Is there a minimum group size?
