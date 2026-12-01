import { Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useChartPalette } from "@/components/ui/ChartThemeProvider";
import type { CashFlowSummary } from "@/lib/cashFlow";
import { formatBRL, formatNetBRL } from "@/lib/money";
import type { TransactionColors } from "../theme";

type Props = {
  summary: CashFlowSummary;
  colors: TransactionColors;
};

const RING_SIZE = 104;
const RING_STROKE = 12;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
/** Visual breathing room between the spent and saved arcs. */
const SEGMENT_GAP = 3;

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
  const hasIncome = income > 0;

  // Share of the money that came in and was spent. Clamped because a period
  // can spend more than it earned.
  const spentFraction = hasIncome ? Math.min(expenses / income, 1) : 0;
  const savedFraction = hasIncome ? Math.max(1 - expenses / income, 0) : 0;

  const hasTwoSegments = spentFraction > 0 && savedFraction > 0;
  const gap = hasTwoSegments ? SEGMENT_GAP : 0;
  // The saved slice starts at 12 o'clock so the positive part is the first
  // thing the eye finds; the spent slice fills the rest of the ring.
  const savedLength = Math.max(savedFraction * RING_CIRCUMFERENCE - gap / 2, 0);
  const spentLength = Math.max(spentFraction * RING_CIRCUMFERENCE - gap / 2, 0);
  const spentRotation =
    -90 + savedFraction * 360 + (gap / 2 / RING_CIRCUMFERENCE) * 360;

  const center = RING_SIZE / 2;
  const rateLabel =
    savingsRate === undefined ? "—" : `${Math.round(savingsRate)}%`;
  const rateCaption = savingsRate === undefined ? "sem entradas" : "economia";
  const rateColor =
    savingsRate === undefined
      ? colors.muted
      : savingsRate < 0
        ? colors.warm
        : colors.foreground;

  const balanceColor = balance < 0 ? colors.warm : savedColor;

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
        <Text className="text-[10px]" style={{ color: colors.subtle }}>
          composição das entradas
        </Text>
      </View>

      <View className="flex-row items-center pt-3">
        <View style={{ width: RING_SIZE, height: RING_SIZE }}>
          <Svg width={RING_SIZE} height={RING_SIZE}>
            <Circle
              cx={center}
              cy={center}
              r={RING_RADIUS}
              stroke={colors.border}
              strokeWidth={RING_STROKE}
              fill="none"
            />
            {savedLength > 0 ? (
              <Circle
                cx={center}
                cy={center}
                r={RING_RADIUS}
                stroke={savedColor}
                strokeWidth={RING_STROKE}
                strokeDasharray={[savedLength, RING_CIRCUMFERENCE]}
                transform={`rotate(-90 ${center} ${center})`}
                fill="none"
              />
            ) : null}
            {spentLength > 0 ? (
              <Circle
                cx={center}
                cy={center}
                r={RING_RADIUS}
                stroke={expenseColor}
                strokeWidth={RING_STROKE}
                strokeDasharray={[spentLength, RING_CIRCUMFERENCE]}
                transform={`rotate(${spentRotation} ${center} ${center})`}
                fill="none"
              />
            ) : null}
          </Svg>
          <View
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              className="px-2 text-xl font-semibold"
              style={{ color: rateColor }}
            >
              {rateLabel}
            </Text>
            <Text
              numberOfLines={1}
              className="pt-0.5 text-[10px]"
              style={{ color: colors.muted }}
            >
              {rateCaption}
            </Text>
          </View>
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
