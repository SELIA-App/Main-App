import { useInfiniteQuery } from "@tanstack/react-query";
import type { AuditLogFilter } from "@/core/entities/audit";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

const PAGE_SIZE = 50;

/**
 * The audit trail (`GET /audit-log`, scope `read:audit`), newest first. Each
 * page's `nextBefore` (a `seq` cursor) becomes the next page's `before`; a
 * null cursor means there is nothing older. Gate `enabled` on `canReadAudit`
 * so a principal without the scope never fires the request.
 */
export function useAuditLog(
  filter: Omit<AuditLogFilter, "before" | "limit">,
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: qk.auditLog(filter),
    queryFn: ({ pageParam }) =>
      gateways.audit.list({ ...filter, before: pageParam, limit: PAGE_SIZE }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => last.nextBefore ?? undefined,
    enabled,
  });
}
