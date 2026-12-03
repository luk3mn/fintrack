import { Text, View } from "react-native";
import { ActivityRings } from "expo-charts";
import {
  ChartThemeProvider,
  useChartPalette,
} from "@/components/ui/ChartThemeProvider";
import type { CashFlowSummary } from "@/lib/cashFlow";
import { formatBRL, formatNetBRL } from "@/lib/money";
import type { TransactionColors } from "../theme";

type Props = {
  summary: CashFlowSummary;
  colors: TransactionColors;
};

const RING_SIZE = 124;
const RING_THICKNESS = 8;
/** Visual breathing room between the three rings. */
const RING_GAP = 3;
const RING_COUNT = 3;
/** Diameter of the empty space inside the rings, where the rate is printed. */
const RING_CENTER_WIDTH =
  RING_SIZE -
  2 * RING_COUNT * RING_THICKNESS -
  2 * (RING_COUNT - 1) * RING_GAP -
  // Small inset so the text never touches the innermost ring.
  4;

/** One sentence that explains the Entradas × Saídas relationship. */
function summaryCaption(summary: CashFlowSummary) {
  const { income, expenses, balance, savingsRate } = summary;

  if (income <= 0 && expenses <= 0) return "Sem movimentação no período.";
  if (income <= 0) return "Nenhuma entrada no período.";
  if (expenses <= 0) return "Nenhuma saída no período.";

  if (balance < 0) {
    return `As saídas passaram das entradas em ${formatBRL(Math.abs(balance))}.`;
  }
  if (balance === 0) return "Entradas e saídas se equilibraram.";

  const rate = savingsRate ?? 0;
  if (rate < 1) return "Você guardou menos de 1% das entradas.";
  if (rate > 99) return "Quase tudo o que entrou ficou com você.";

  return `Você guardou ${Math.round(rate)}% das entradas.`;
}

type RowProps = {
  label: string;
  value: string;
  dotColor: string;
  valueColor: string;
  colors: TransactionColors;
  emphasized?: boolean;
};

function SummaryRow({
  label,
  value,
  dotColor,
  valueColor,
  colors,
  emphasized = false,
}: RowProps) {
  return (
    <View className="flex-row items-center justify-between py-1">
      <View className="flex-row items-center gap-2">
        <View
          className="size-1.5 rounded-full"
          style={{ backgroundColor: dotColor }}
        />
        <Text
          className={emphasized ? "text-xs font-medium" : "text-xs"}
          style={{ color: colors.muted }}
        >
          {label}
        </Text>
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        className="pl-3 text-sm font-semibold"
        style={{ color: valueColor }}
      >
        {value}
      </Text>
    </View>
  );
}

export function TransactionSummary({ summary, colors }: Props) {
  const palette = useChartPalette();
  const incomeColor = palette[0];
  const expenseColor = palette[1];
  const savedColor = palette[2];

  const { income, expenses, balance, savingsRate } = summary;

  const rateLabel =
    savingsRate === undefined ? "—" : `${Math.round(savingsRate)}%`;
  const rateCaption =
    savingsRate !== undefined
      ? "economia"
      : income <= 0
        ? "sem entradas"
        : expenses <= 0
          ? "sem saídas"
          : "entradas baixas";
  const rateColor =
    savingsRate === undefined
      ? colors.muted
      : savingsRate < 0
        ? colors.warm
        : colors.foreground;

  const balanceColor = balance < 0 ? colors.warm : savedColor;

  // All rings use the same scale so their arc lengths can be compared
  // directly: the largest value fills its ring, the others show their share.
  const ringMax = Math.max(income, expenses, 1);

  return (
    <View
      accessible
      accessibilityLabel={`Resumo do período: entradas ${formatBRL(
        income,
      )}, saídas ${formatBRL(expenses)}, economia ${formatBRL(balance)}.`}
      className="rounded-3xl px-4 py-4"
      style={{ backgroundColor: colors.card }}
    >
      <View className="flex-row items-center justify-between">
        <Text
          className="text-[11px] font-medium uppercase tracking-wider"
          style={{ color: colors.muted }}
        >
          Resumo do período
        </Text>
        <Text
          className="shrink text-[10px]"
          style={{ color: colors.subtle, textAlign: "right" }}
          numberOfLines={1}
        >
          entradas · saídas · economia
        </Text>
      </View>

      <View className="flex-row items-center pt-3">
        <View style={{ width: RING_SIZE, height: RING_SIZE }}>
          <ChartThemeProvider>
            <ActivityRings
              rings={[
                {
                  label: "Entradas",
                  value: income,
                  max: ringMax,
                  color: incomeColor,
                },
                {
                  label: "Saídas",
                  value: expenses,
                  max: ringMax,
                  color: expenseColor,
                },
                {
                  label: "Economia",
                  value: balance,
                  max: ringMax,
                  color: savedColor,
                },
              ]}
              size={RING_SIZE}
              thickness={RING_THICKNESS}
              gap={RING_GAP}
              legend="none"
              animate
              accessibilityLabel={`Entradas ${formatBRL(income)}, saídas ${formatBRL(expenses)}, economia ${formatBRL(balance)}`}
            >
              <View
                className="items-center"
                style={{ width: RING_CENTER_WIDTH }}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.6}
                  className="text-xl font-semibold"
                  style={{ color: rateColor }}
                >
                  {rateLabel}
                </Text>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                  className="pt-0.5 text-[10px]"
                  style={{ color: colors.muted }}
                >
                  {rateCaption}
                </Text>
              </View>
            </ActivityRings>
          </ChartThemeProvider>
        </View>

        <View className="min-w-0 flex-1 pl-5">
          <SummaryRow
            label="Entradas"
            value={formatBRL(income)}
            dotColor={incomeColor}
            valueColor={colors.foreground}
            colors={colors}
          />
          <SummaryRow
            label="Saídas"
            value={formatBRL(expenses)}
            dotColor={expenseColor}
            valueColor={colors.foreground}
            colors={colors}
          />
          <View
            className="my-2 h-px"
            style={{ backgroundColor: colors.border }}
          />
          <SummaryRow
            label="Saldo"
            value={formatNetBRL(balance)}
            dotColor={balanceColor}
            valueColor={balanceColor}
            colors={colors}
            emphasized
          />
        </View>
      </View>

      <Text
        className="pt-3 text-[11px] leading-4"
        style={{ color: colors.muted }}
      >
        {summaryCaption(summary)}
      </Text>
    </View>
  );
}
