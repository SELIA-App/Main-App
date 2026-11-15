---
status: done
blocked-by: [01, 02, 03, 06]
---

# Accommodation desks

## Goal

Bring the accommodation desks to the plan and to parity with the previous system.

## Scope

- Port from `feat/mobile-bus-boarding`: the previous look of Регистратура,
  Участници, Разпределение по стаи (without the substitute button); desk
  registration (`POST /events/:eventId/participants`, account lookup by exact
  e-mail or phone) and the "Добави участник" page, also reachable from the
  Events participant list; the parent-details dialog as a short view of
  `PATCH /registrations/:id` (no separate guardian route).
- Plan §3 desk rows; §4 Accommodation table (reception moves a group to another
  hotel); inline transport type on Участници (switching to `personal` takes the
  participant off their coach).
- `/accommodation` drops bus-boarding, in-bus, all-data and statistics.

## Done when

- Desks without `accommodation:arrivals|admin` cannot mark a new participant
  arrived; nobody on staff can change phone or e-mail after creation.
