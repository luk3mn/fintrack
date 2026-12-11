import { Text, View } from "react-native";
import { formatBRL } from "@/lib/money";
import type { PlanMonthState } from "@/lib/planning";
import { useThemeColors } from "@/theme/tokens";
import type { Cents } from "@/types/domain";

type Props = {
  plannedTotal: Cents;
  actualTotal: Cents;
  plannedToDate: Cents;
  remaining: Cents;
  ratio: number;
  paceRatio: number;
  projected: Cents;
  monthState: PlanMonthState;
  elapsedDays: number;
};

export function PlanningSummaryCard({
  plannedTotal,
  actualTotal,
  plannedToDate,
  remaining,
  ratio,
  paceRatio,
  projected,
  monthState,
  elapsedDays,
}: Props) {
  const colors = useThemeColors();

  // Mid-month the fair comparison is against the pace, not the full plan: on
  // day 3 almost any month looks "under budget".
  const progress =
    monthState === "future" ? 0 : monthState === "current" ? paceRatio : ratio;
  const color =
    monthState === "future"
      ? colors.muted
      : progress > 1
        ? colors.danger
        : progress >= 0.8
          ? colors.warm
          : colors.primary;
  const percent = Math.round(progress * 100);
  const chip =
    monthState === "future"
      ? "Ainda não começou"
      : `${percent}% ${monthState === "current" ? "do ritmo" : "do plano"}`;

  const projectionAbove = projected > plannedTotal;

  return (
    <View
      accessible
      accessibilityLabel={`Planejamento do mês: ${formatBRL(
        plannedTotal,
      )} previstos, ${formatBRL(actualTotal)} gastos, ${percent}% ${
        monthState === "current" ? "do ritmo" : "do plano"
      }.`}
      className="rounded-3xl px-4 py-4"
      style={{ backgroundColor: colors.card }}
    >
      <View className="flex-row items-start justify-between">
        <View className="min-w-0 flex-1 pr-3">
          <Text
            className="text-[11px] font-medium uppercase tracking-wider"
            style={{ color: colors.muted }}
          >
            Planejado no mês
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            className="pt-1 text-2xl font-semibold text-foreground"
          >
            {formatBRL(plannedTotal)}
          </Text>
        </View>

        <View
          className="rounded-full px-2.5 py-1"
          style={{
            backgroundColor:
              monthState === "future" ? colors.tile : `${color}22`,
          }}
        >
          <Text
            className="text-[10px] font-semibold"
            style={{ color: monthState === "future" ? colors.muted : color }}
          >
            {chip}
          </Text>
        </View>
      </View>

      <View
        className="mt-3 h-2 overflow-hidden rounded-full"
        style={{ backgroundColor: colors.border }}
      >
        <View
          className="h-2 rounded-full"
          style={{
            width: `${Math.min(Math.max(progress, 0), 1) * 100}%`,
            backgroundColor: color,
          }}
        />
      </View>

      <View className="flex-row items-center justify-between pt-2">
        <Text className="text-xs" style={{ color: colors.muted }}>
          {formatBRL(actualTotal)} gastos
        </Text>
        <Text
          className="text-xs font-medium"
          style={{
            color: remaining < 0 ? colors.danger : colors.muted,
          }}
        >
          {remaining < 0
            ? `${formatBRL(Math.abs(remaining))} acima do plano`
            : `${formatBRL(remaining)} restantes`}
        </Text>
      </View>

      <View className="pt-2">
        {monthState === "future" ? (
          <Text className="text-[11px]" style={{ color: colors.muted }}>
            O mês ainda não começou. Este é o plano que vai valer até você
            ajustar.
          </Text>
        ) : monthState === "past" ? (
          <Text className="text-[11px]" style={{ color: colors.muted }}>
            Fechou em {Math.round(ratio * 100)}% do plano.
          </Text>
        ) : (
          <>
            <Text className="text-[11px]" style={{ color: colors.muted }}>
              Até o dia {elapsedDays}: {formatBRL(plannedToDate)} previstos.
            </Text>
            {elapsedDays >= 3 ? (
              <Text
                className="pt-0.5 text-[11px]"
                style={{ color: projectionAbove ? colors.warm : colors.muted }}
              >
                Projeção de {formatBRL(projected)} para o mês
                {projectionAbove ? " — acima do plano." : "."}
              </Text>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}
