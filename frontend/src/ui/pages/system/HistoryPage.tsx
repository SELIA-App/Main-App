import { AuditHistory } from "@/ui/components/audit/AuditHistory";

/** `/system/history` — the history of every event, and of what belongs to none. */
export function HistoryPage() {
  return <AuditHistory scope={{ kind: "global" }} />;
}
