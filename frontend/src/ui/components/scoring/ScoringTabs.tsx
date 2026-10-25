import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { TabsList, TabsTrigger } from "@/ui/components/ui/tabs";

/** Scoring's tabs: on white, the selected one filled with the module colour (`--primary`). */
export function ScoringTabsList({ className, ...props }: ComponentProps<typeof TabsList>) {
  return (
    <TabsList
      className={cn("h-auto flex-wrap justify-start border border-border bg-card", className)}
      {...props}
    />
  );
}

export function ScoringTabsTrigger({ className, ...props }: ComponentProps<typeof TabsTrigger>) {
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
