# Points are always shown with two decimals

A Juror gives at most one decimal per criterion, but averages over several
jurors and totals have more, and they are rounded to two decimals before they
are compared (ADR 0016). The screens showed one decimal, so two participants
with different places could read the same, and the protocols would not match
the screen. Every Points (GLOSSARY.md) value that is shown — on screens, in
awards, in Protocols and other exports — now has exactly two decimals,
„8,50“ and not „8,5“. Inputs where a juror or an organizer types points keep
what was typed.

In Excel, points stay numbers with the format `0.00`, so they can still be
summed and sorted; Excel shows the decimal comma from the reader's locale.

## Considered Options

- **As many decimals as the value has:** rejected. A column of „8“, „8,5“ and
  „8,33“ does not line up, and „8,3“ hides whether it was rounded.
- **One decimal, as jurors enter:** rejected. Averages and totals are compared
  with two, so places could differ with no visible difference.

## Consequences

- One formatting helper is the only way points are shown in the SPA; a screen
  that formats points on its own is a bug.
- Values sent to external systems (APIs, imports) are not affected; only what
  people read.
