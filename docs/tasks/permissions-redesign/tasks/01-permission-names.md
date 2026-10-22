---
status: open
blocked-by: []
---

# New permission names on every route

## Goal

Rename every guard to the `<module>:<function>` permissions, 1:1 with the
endpoint map, before any behaviour changes.

## Scope

- Plan §2 (permissions), §4 (every "New" column that is only a rename).
- Backend: `requireScopes(...)` on every route; `/ws/scoring` checks
  (`server.ts`); M2M `service:*` names.
- Frontend: scope predicates (`application/me.ts`,
  `ui/components/accommodation/scopes.ts`) and `logtoConfig.ts` scope list.
- Docs: `backend/docs/logto-setup.md` scope table, roles (§3) and access tiers.

## Done when

- No `manage:*`, `read:*`, `write:*` or `delete:events` name is enforced or
  requested anywhere.
- The `logto-setup.md` scope table equals the scopes enforced in code.
