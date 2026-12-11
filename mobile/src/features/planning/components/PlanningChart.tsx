import { AreaSeriesChart, type ChartConfig } from "expo-charts";
import { useState } from "react";
import { Text, View } from "react-native";
import {
  ChartThemeProvider,
  useChartPalette,
} from "@/components/ui/ChartThemeProvider";
import { ChartTapToggle } from "@/components/ui/ChartTapToggle";
import { formatBRL, formatBRLShort } from "@/lib/money";
import type { PlanMonthState } from "@/lib/planning";
import { useThemeColors } from "@/theme/tokens";
import type { PlanningDayPoint } from "../hooks/usePlanning";

type Props = {
  rows: PlanningDayPoint[];
  /** Month name for the selected-day caption, e.g. `dezembro`. */
  monthLabel: string;
  monthState: PlanMonthState;
};

const CHART_HEIGHT = 170;

function lastActualIndex(rows: PlanningDayPoint[]) {
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    if (rows[index].actual !== null) return index;
  }
  return 0;
}

function MiniStat({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <View className="flex-1">
      <View className="flex-row items-center gap-2">
        <View
          className="size-2 rounded-full"
          style={{ backgroundColor: color }}
        />
        <Text className="text-xs text-muted">{label}</Text>
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        className="pt-1 text-sm font-semibold text-foreground"
      >
        {value}
      </Text>
    </View>
  );
}

function paceLabel(selected: PlanningDayPoint) {
  if (selected.actual === null) return "Sem gasto real ainda";
  if (selected.actual === selected.planned) return "No ritmo planejado";

  const diff = Math.abs(selected.actual - selected.planned);
  return selected.actual > selected.planned
    ? `${formatBRL(diff)} acima do ritmo`
    : `${formatBRL(diff)} abaixo do ritmo`;
}

/**
 * Cumulative real spending against the planned pace, as a two-area chart.
 * The planned line spreads the month's fixed costs evenly; the real area stops
 * at the last day with data, so a running month never invents future spending.
 */
export function PlanningChart({ rows, monthLabel, monthState }: Props) {
  const colors = useThemeColors();
  const palette = useChartPalette();
  // A calm target colour for the plan and the usual accent for real spending.
  const plannedColor = palette[1];
  const actualColor = palette[0];

  const dataKey = rows
    .map((row) => `${row.day}:${row.planned}:${row.actual}`)
    .join("|");
  // A future month has no real data: show the plan at month end instead of
  // calling day 1's fraction of the plan "the" plan.
  const defaultIndex =
    monthState === "future" ? rows.length - 1 : lastActualIndex(rows);

  // Start with no pinned tooltip: the chart stays clean and the caption below
  // already shows the last day with real spending. Tapping pins a day.
  const [tooltip, setTooltip] = useState<{
    key: string;
    index: number | null;
  }>(() => ({ key: dataKey, index: null }));

  // Reset the pinned point when the month or its real values change.
  if (tooltip.key !== dataKey) {
    setTooltip({ key: dataKey, index: null });
  }

  const tooltipIndex = tooltip.key === dataKey ? tooltip.index : null;
  const selectedIndex = tooltipIndex ?? defaultIndex;
  const selected = rows[selectedIndex] ?? rows[rows.length - 1];

  const data = rows.map((row) => ({
    label: row.label,
    planned: row.planned,
    actual: row.actual,
  }));

  const config: ChartConfig = {
    // The plan is a lightly hatched target zone; the real area stays solid
    // enough to read as the month's actual spending.
    planned: { label: "Planejado", color: plannedColor, variant: "lines" },
    actual: { label: "Real", color: actualColor },
  };

  const chart = (
    <ChartTapToggle
      count={rows.length}
      activeIndex={tooltipIndex}
      onIndexChange={(index) => setTooltip({ key: dataKey, index })}
    >
      <ChartThemeProvider>
        <AreaSeriesChart
          data={data}
          config={config}
          keys={["planned", "actual"]}
          xKey="label"
          height={CHART_HEIGHT}
          curve="monotone"
          strokeWidth={2}
          fillVariant="gradient"
          fillOpacity={0.25}
          showDots={false}
          showGrid
          gridStyle="dashed"
          showYAxis={false}
          showLegend
          legendMode="none"
          legendPosition="top"
          // The caption below the chart is the tooltip: it carries the pace
          // comparison, so a floating bubble would just cover the area.
          showTooltip={false}
          activeIndex={tooltipIndex}
          formatValue={formatBRLShort}
          accessibilityLabel={`Gasto real e planejado por dia em ${monthLabel}.`}
          style={{ width: "100%" }}
        />
      </ChartThemeProvider>
    </ChartTapToggle>
  );

  return (
    <View className="rounded-3xl bg-card px-4 py-3">
      <View className="flex-row items-center justify-between gap-3">
        <Text numberOfLines={1} className="flex-1 text-xs text-muted">
          Real × planejado, acumulado no mês
        </Text>
      </View>

      <View className="pt-2">{chart}</View>

      <View className="mt-3 flex-row items-center gap-3 rounded-2xl bg-tile px-3 py-2">
        <View className="min-w-0 flex-1">
          <Text
            numberOfLines={1}
            className="text-xs font-semibold text-foreground"
          >
            {selected ? selected.fullLabel : monthLabel}
          </Text>
          <Text
            numberOfLines={2}
            className="pt-0.5 text-xs"
            style={{
              color:
                selected && selected.actual !== null
                  ? selected.actual > selected.planned
                    ? colors.danger
                    : colors.muted
                  : colors.muted,
            }}
          >
            {selected ? paceLabel(selected) : "Sem gasto real ainda"}
          </Text>
        </View>
        <MiniStat
          label="Planejado"
          value={formatBRLShort(selected?.planned ?? 0)}
          color={plannedColor}
        />
        <MiniStat
          label="Real"
          value={
            selected?.actual === null || selected?.actual === undefined
              ? "—"
              : formatBRLShort(selected.actual)
          }
          color={actualColor}
        />
      </View>
    </View>
  );
}
