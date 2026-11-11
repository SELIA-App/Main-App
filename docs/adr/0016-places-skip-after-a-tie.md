# Places skip after a tie, and those not qualified for Top-N are placed too

The ranking used dense places (1, 1, 2). The contests award and print places
as competitions usually do: two participants tied at first are both first,
and the next one is third (1, 1, 3). This applies everywhere a Place
(GLOSSARY.md) is shown or used — the ranking screen, awards, certificates and
Protocols — so a place never reads differently on screen and on paper.

Totals are rounded to two decimals before they are compared, and points are
shown with two decimals (ADR 0017), so two participants who look equal on
paper are always tied. In a group category places count groups, not members:
two groups tied at first are first, the next group is third, however many
members they have.

Participants not qualified for a Top-N phase are placed as well, after the
qualified, the places continuing. For them only the criteria of the phases
they took part in are required, so their result can become official; before,
eligibility required every jury criterion of the scope, and they stayed
Pending results for good.

## Considered Options

- **Keep dense places on screen, skip only in protocols:** rejected. The same
  participant would have two different places.
- **Leave those not qualified without a place:** rejected. The final ranking
  lists everyone, and they did compete in the earlier phases.

## Consequences

- Awards that show the first 10 places when no Top-N is set show fewer people
  when there are ties above the tenth place.
- Certificates that print a place may print a different number than before for
  the same scores.
- Top-N does not change: its cutoff is by total, tie-inclusive, not by place.
- The qualified are always placed before those not qualified, even if one of
  them scored nothing in the Top-N phase; Top-N is frozen from the earlier
  phases, so those not qualified cannot overtake.
- Top-N applies while its phase or a later one is the event's current phase.
  With no current phase it does not apply, and protocols warn about it.
