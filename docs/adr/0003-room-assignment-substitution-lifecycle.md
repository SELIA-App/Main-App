# Substituted participants in room assignments act as freed placeholders

When an on-the-spot participant substitution occurs (at the coach or at the
Registry), the original registration is cancelled (`cancelled_by_admin`) and a
replacement registration is created. If the original participant was already
assigned to a hotel room, their bed assignment requires careful reconciliation:
substitutions occur under time-critical field conditions where the replacement's
gender or accommodation requirements may differ from the original student.

We decided that on substitution, the database retains the original participant's
room assignment record as a soft reference, and the Room Manager
(`RoomManagerPage`) treats it as a non-occupying **freed bed placeholder**:

1. **Full Identity Display**: Substituted occupants are resolved from
   `historicalSubstitutions`, showing their original name, school, gender, and
   registration code on a muted, dashed card tagged `ЗАМЕНЕН (ОСВОБОДЕНО)`.
2. **Non-Occupying for Capacity**: Substituted placeholders do **not** count
   towards the room's occupied capacity. A 3-bed room with 2 active students and
   1 substituted student reports `2 / 3 места (1 свободно)` and flags as
   available in the `Свободни места` filter.
3. **Replacement-Specific Auto-Swap**: When staff drags and drops the **exact
   replacement** (identified via the `[ref:<replacementRegistrationId>]`
   metadata) into the room, the substituted placeholder is automatically evicted
   and the replacement takes the bed. Dropping any other participant appends them
   normally without evicting the placeholder.
4. **Manual Clearance**: Staff can dismiss the placeholder at any time via the
   `✕` control.

## Considered Options

- **Immediate DB Eviction (`DELETE FROM room_assignments`)** — rejected:
  stripping the room assignment immediately destroys the physical context on the
  room board. Accommodation staff have no visual indication of which room or bed
  was vacated, forcing them to search audit logs.
- **Automatic DB Transfer (`UPDATE room_assignments SET registration_id = replacement.id`)**
  — rejected: substitutions frequently occur at coach boarding. Automatically
  placing a replacement student into the predecessor's room risks violating hotel
  policies or placing students into mixed-gender rooms without staff review.

## Consequences

- The `room_assignments` table in PostgreSQL temporarily retains rows referencing
  cancelled registrations until staff either places the replacement into that
  room or dismisses the placeholder.
- Room capacity, filtering, and stats calculations in the Room Manager must
  consistently filter out substituted registrations from active occupant tallies.
