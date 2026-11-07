# Each module keeps its own Call status, but Not coming is one fact

Accommodation and Logistics both phone participants before the event, for
different reasons: the desks to settle rooms and payments, the escorts to know
who will be at the coach. One shared Call status (GLOSSARY.md) let one module's
call mark the other's as done, so each now keeps its own
(`participant_logistics.call_status` for Accommodation,
`logistics_call_status` for Logistics). Not coming is different: someone not
coming is not coming for anyone, so the coach marks the same `will_attend` the
desks and the Registry already set, not a coach-only flag. It is still not a
cancellation: the participant keeps their travel group, room and coach until
that is settled.

While someone is marked Not coming, the server refuses the coach's own writes
for them (409): boarding, Logistics' Call status and transport paid on the bus.
Only a Substitution can still be recorded there. Marking it is refused for
someone already aboard and records Logistics' call as made. It is undone either
on its own, for a mark made by mistake, or together with boarding. The desks'
fields stay free.

## Considered Options

- **One Call status shared by both modules:** rejected. One module's call
  marked the other's as done.
- **A coach-only "not travelling with us" flag:** rejected. Someone coming by
  other transport is a change of coach, not Not coming, and a second flag would
  let the coach and the desks disagree about the same person.
- **Locking only in the UI:** rejected. A stale tab or a direct request would
  still record payment for someone marked Not coming.

## Consequences

- Wherever both Call statuses are shown, the screen names the module:
  „Обаждане (настаняване)“, „Обаждане (логистика)“.
- An escort's list carries `willAttend` in the Travel field group as well,
  because escorts do not get the Accommodation group.

## Update — 2026-11-07

Scoring honours the same fact. While someone is marked Not coming, the server
refuses turning in their work and every score write for them (409), with any
scoring permission; what was already recorded stays and can be read. The
scoring board and the turn-in desk show them grey at the bottom with
„Няма да дойде“ instead of „Не е пристигнал“. Recording their Arrival undoes
the mark, so someone who came after all is unlocked at the Registry.
