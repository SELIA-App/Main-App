import { useState, type ReactNode } from "react";
import { Info } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/ui/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/components/ui/tooltip";

export type ChartView = "chart" | "data";

/**
 * A statistics block whose body is shown as a chart or as the numbers, picked
 * with „Графика“ / „Данни“ beside its heading; the chart by default. `info`
 * explains who is counted, behind an „i“ beside the heading.
 */
export function ChartDataBlock({
  title,
  info,
  aside,
  chart,
  data,
  className,
}: {
  title: string;
  /** Who is counted, shown on hovering or focusing the „i“. */
  info?: string;
  /** Beside the heading, e.g. a total. */
  aside?: ReactNode;
  chart: ReactNode;
  data: ReactNode;
  className?: string;
}) {
  const [view, setView] = useState<ChartView>("chart");
  return (
    <div className={`self-start border-l-2 border-primary/70 pl-4 ${className ?? ""}`.trim()}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-1.5">
          <h3 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h3>
          {info ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={`Какво се брои: ${title}`}
                  className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Info className="size-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-72">{info}</TooltipContent>
            </Tooltip>
          ) : null}
        </div>
        <div className="flex items-center gap-3">
          {aside}
          <Tabs value={view} onValueChange={(v) => setView(v as ChartView)}>
            <TabsList className="h-8">
              <TabsTrigger value="chart" className="px-2.5 text-xs">
                Графика
              </TabsTrigger>
              <TabsTrigger value="data" className="px-2.5 text-xs">
                Данни
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>
      <div className="mt-3">{view === "chart" ? chart : data}</div>
    </div>
  );
}
