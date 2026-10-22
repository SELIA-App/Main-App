import { AuditHistory } from "@/ui/components/audit/AuditHistory";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

/** `/admin/events/:slug/audit-log` — the history of one event. */
export function AuditLogPage() {
  const { eventId } = useScopedEvent();
  return <AuditHistory scope={{ kind: "event", eventId }} />;
}
