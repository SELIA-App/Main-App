import { useState, type ReactNode } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/ui/components/ui/tabs";

export type ChartView = "chart" | "data";

/**
 * A statistics block whose body is shown as a chart or as the numbers, picked
 * with „Графика“ / „Данни“ beside its heading; the chart by default.
 */
export function ChartDataBlock({
  title,
  aside,
  chart,
  data,
  className,
}: {
  title: string;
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
        <h3 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h3>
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
