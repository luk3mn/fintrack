import { Text, View } from "react-native";
import { formatBRLCompact } from "@/lib/money";
import type { CashFlowSummary } from "@/lib/cashFlow";
import type { TransactionColors } from "../theme";

type Props = {
  summary: CashFlowSummary;
  colors: TransactionColors;
};

type SummaryItem = {
  label: string;
  value: string;
  /** Optional supporting value shown under the main figure. */
  hint?: string;
};

export function TransactionSummary({ summary, colors }: Props) {
  // Same rate used by the overview, so both screens show the same economy.
  const savingsRate = summary.savingsRate;

  const items: SummaryItem[] = [
    { label: "ENTRADAS", value: formatBRLCompact(summary.income) },
    { label: "SAÍDAS", value: formatBRLCompact(summary.expenses) },
    {
      label: "ECONOMIA",
      value: savingsRate === undefined ? "—" : `${Math.round(savingsRate)}%`,
      hint: formatBRLCompact(summary.balance),
    },
  ];

  return (
    <View
      className="flex-row rounded-2xl px-4 py-4"
      style={{ backgroundColor: colors.card }}
    >
      {items.map((item, index) => (
        <View key={item.label} className="flex-1">
          <Text
            className="text-xs font-medium tracking-wide"
            style={{ color: colors.muted }}
          >
            {item.label}
          </Text>
          <Text
            className={`pt-2 text-base font-semibold ${
              index === 0 ? "pr-1" : "pl-1"
            }`}
            style={{ color: colors.figure }}
            numberOfLines={1}
          >
            {item.value}
          </Text>
          {item.hint ? (
            <Text
              className="pt-0.5 text-[10px]"
              style={{ color: colors.muted }}
              numberOfLines={1}
            >
              {item.hint}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
