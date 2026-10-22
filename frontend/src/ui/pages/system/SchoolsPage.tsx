import { PageHeader } from "@/ui/components/admin/PageHeader";
import { SchoolsTab } from "./SchoolsTab";

export function SchoolsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Платформа"
        title="Училища"
        description="Глобален справочник на училищата за всички състезания. Редактирайте кратката форма и управлявайте активността."
      />
      <SchoolsTab hideHeader />
    </div>
  );
}
