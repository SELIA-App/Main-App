import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { TabsList, TabsTrigger } from "@/ui/components/ui/tabs";

/** A module's tabs: on white, the selected one filled with the module colour (`--primary`). */
export function ModuleTabsList({ className, ...props }: ComponentProps<typeof TabsList>) {
  return (
    <TabsList
      // The base list fixes its height on a horizontal Tabs (`…/tabs:h-9`), so
      // wrapped rows on a narrow screen would spill over what follows.
      className={cn(
        "h-auto flex-wrap justify-start border border-border bg-card group-data-[orientation=horizontal]/tabs:h-auto",
        className,
      )}
      {...props}
    />
  );
}

export function ModuleTabsTrigger({ className, ...props }: ComponentProps<typeof TabsTrigger>) {
  return (
    <TabsTrigger
      className={cn(
        "flex-none hover:bg-primary/10",
        "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:hover:bg-primary",
        "dark:data-[state=active]:border-primary dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground",
        className,
      )}
      {...props}
    />
  );
}
