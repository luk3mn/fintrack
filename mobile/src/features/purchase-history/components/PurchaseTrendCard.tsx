import { Ionicons } from "@expo/vector-icons";
import { BarChart } from "expo-charts";
import { useState } from "react";
import { Text, View } from "react-native";
import {
  ChartThemeProvider,
  useChartPalette,
} from "@/components/ui/ChartThemeProvider";
import { formatBRL, formatBRLShort } from "@/lib/money";
import type { PurchaseHistorySummary } from "@/lib/purchaseInsights";
import { useThemeColors } from "@/theme/tokens";

type Props = {
  summary: PurchaseHistorySummary;
};

const CHART_HEIGHT = 150;

function formatVariation(value: number) {
  const rounded = Math.abs(value) < 0.05 ? 0 : value;

  return `${rounded > 0 ? "+" : ""}${rounded.toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
  })}%`;
}

/** Monthly shopping spend and the selected month, from real receipts only. */
export function PurchaseTrendCard({ summary }: Props) {
  const colors = useThemeColors();
  const palette = useChartPalette();
  const [selected, setSelected] = useState(summary.months.length - 1);
  const index = Math.min(Math.max(selected, 0), summary.months.length - 1);
  const month = summary.months[index];
  const hasSpend = summary.months.some((entry) => entry.totalCents > 0);
  const change = summary.changePct;
  const changeColor =
    change === null
      ? colors.muted
      : change > 0
        ? colors.danger
        : colors.primary;

  return (
    <View className="rounded-3xl bg-card px-4 py-3">
      <View className="flex-row items-center justify-between gap-3">
        <Text className="text-xs text-muted">Gasto por mês</Text>
        {change !== null ? (
          <View
            className="flex-row items-center gap-1 rounded-full px-2.5 py-1"
            style={{ backgroundColor: `${changeColor}22` }}
          >
            <Ionicons
              name={change > 0 ? "trending-up" : "trending-down"}
              size={12}
              color={changeColor}
            />
            <Text
              className="text-[10px] font-semibold"
              style={{ color: changeColor }}
            >
              {formatVariation(change)}
            </Text>
          </View>
        ) : null}
      </View>

      {hasSpend ? (
        <View className="pt-2">
          <ChartThemeProvider>
            <BarChart
              data={summary.months.map((entry) => entry.totalCents)}
              primaryColor={palette[0]}
              height={CHART_HEIGHT}
              showGrid
              gridCount={3}
              showYAxisLabels={false}
              showXAxisLabels
              animate
              selectedIndex={index}
              onBarPress={(_, pressed) => setSelected(pressed)}
              formatLabel={(position) => summary.months[position]?.label ?? ""}
              formatValue={formatBRLShort}
              style={{ width: "100%" }}
            />
          </ChartThemeProvider>
        </View>
      ) : (
        <Text className="py-6 text-center text-xs text-muted">
          Nenhuma compra registrada nos últimos meses.
        </Text>
      )}

      {month ? (
        <View
          accessible
          accessibilityLabel={`Resumo por mês: ${summary.months
            .map(
              (entry) => `${entry.fullLabel}, ${formatBRL(entry.totalCents)}`,
            )
            .join("; ")}`}
          className="mt-2 rounded-2xl bg-tile px-3 py-2"
        >
          <Text
            numberOfLines={1}
            className="text-xs font-semibold text-foreground"
          >
            {month.fullLabel}
          </Text>
          <View className="flex-row items-end justify-between gap-3 pt-0.5">
            <Text className="text-xs text-muted">
              {month.receiptCount}{" "}
              {month.receiptCount === 1 ? "cupom" : "cupons"}
              {month.receiptCount > 0
                ? ` · média ${formatBRL(month.averageCents)}`
                : " · sem compras"}
            </Text>
            <Text className="text-sm font-semibold text-foreground">
              {formatBRL(month.totalCents)}
            </Text>
          </View>
        </View>
      ) : null}

      {change !== null ? (
        <Text className="pt-2 text-[11px] text-muted">
          Comparado ao mês anterior.
        </Text>
      ) : null}
    </View>
  );
}
