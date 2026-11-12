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
        "h-auto shrink-0 flex-wrap justify-start border border-border bg-card group-data-[orientation=horizontal]/tabs:h-auto",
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
        // The base trigger is as tall as the list (`h-[calc(100%-1px)]`): with
        // wrapped rows that is every row's height, so the first row would fill
        // the list and the others spill under what follows. Each row sizes itself.
        "h-auto flex-none hover:bg-primary/10",
        "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:hover:bg-primary",
        "dark:data-[state=active]:border-primary dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground",
        className,
      )}
      {...props}
    />
  );
}
