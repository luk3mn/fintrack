import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { formatBRL } from "@/lib/money";
import {
  buildPriceHistory,
  summarizePurchaseHistory,
} from "@/lib/purchaseInsights";
import type { Receipt } from "@/lib/receipts";
import { useThemeColors } from "@/theme/tokens";
import { PriceHistoryRow } from "../components/PriceHistoryRow";
import { PurchaseTrendCard } from "../components/PurchaseTrendCard";
import { usePurchaseHistory } from "../hooks/usePurchaseHistory";

const TOP_PADDING = 24;
const MAX_PRICE_ITEMS = 30;
const MAX_RECEIPTS = 8;

function formatDate(value: string | null) {
  if (!value) return null;

  const date = new Date(`${value.slice(0, 10)}T12:00:00`);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("pt-BR");
}

function receiptDate(receipt: Receipt) {
  return formatDate(receipt.issuedAt ?? receipt.importedAt);
}

export function PurchaseHistoryScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { receipts, isReady } = usePurchaseHistory();

  const summary = useMemo(() => summarizePurchaseHistory(receipts), [receipts]);
  const priceHistory = useMemo(() => buildPriceHistory(receipts), [receipts]);
  const recentReceipts = receipts.slice(0, MAX_RECEIPTS);
  const visiblePrices = priceHistory.slice(0, MAX_PRICE_ITEMS);

  if (!isReady) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color={colors.muted} />
      </View>
    );
  }

  const lastPurchase = formatDate(summary.lastPurchasedAt);
  const hasReceipts = receipts.length > 0;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{
        paddingTop: insets.top > 0 ? insets.top + 12 : TOP_PADDING,
        paddingBottom: insets.bottom + 40,
      }}
      showsVerticalScrollIndicator={false}
    >
      <View className="px-4">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            className="p-1 active:opacity-70"
          >
            <Ionicons name="chevron-back" size={20} color={colors.foreground} />
          </Pressable>
          <View className="min-w-0 flex-1">
            <Text className="text-2xl font-semibold text-foreground">
              Histórico de compras
            </Text>
          </View>
        </View>

        <Text className="pt-2 text-xs text-muted">
          Preços, gastos e tendências a partir dos cupons importados.
        </Text>

        {!hasReceipts ? (
          <View className="mt-4 items-center rounded-3xl bg-card px-4 py-6">
            <View
              className="size-12 items-center justify-center rounded-full"
              style={{ backgroundColor: colors.tile }}
            >
              <Ionicons
                name="receipt-outline"
                size={22}
                color={colors.accent}
              />
            </View>
            <Text className="pt-3 text-base font-semibold text-foreground">
              Nenhum cupom importado
            </Text>
            <Text className="pt-1 text-center text-xs text-muted">
              Importe um cupom fiscal para guardar os preços reais e acompanhar
              quanto você gasta no mercado.
            </Text>
            <View className="w-full pt-4">
              <Button
                title="Importar cupom"
                onPress={() => router.push("/receipt-import")}
              />
            </View>
          </View>
        ) : (
          <>
            <View className="pt-4">
              <View
                className="rounded-3xl px-4 py-4"
                style={{ backgroundColor: colors.card }}
              >
                <View className="flex-row items-start justify-between gap-3">
                  <View className="min-w-0 flex-1">
                    <Text
                      className="text-[11px] font-medium uppercase tracking-wider"
                      style={{ color: colors.muted }}
                    >
                      Gasto registrado
                    </Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                      className="pt-1 text-2xl font-semibold text-foreground"
                    >
                      {formatBRL(summary.totalCents)}
                    </Text>
                  </View>

                  <View
                    className="rounded-full px-2.5 py-1"
                    style={{ backgroundColor: `${colors.primary}22` }}
                  >
                    <Text
                      className="text-[10px] font-semibold"
                      style={{ color: colors.primary }}
                    >
                      {summary.receiptCount}{" "}
                      {summary.receiptCount === 1 ? "cupom" : "cupons"}
                    </Text>
                  </View>
                </View>

                <View className="flex-row gap-4 pt-3">
                  <View className="flex-1">
                    <Text
                      className="text-[10px] uppercase tracking-wider"
                      style={{ color: colors.muted }}
                    >
                      Média por cupom
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="pt-0.5 text-sm font-semibold text-foreground"
                    >
                      {formatBRL(summary.averageBasketCents)}
                    </Text>
                  </View>
                  <View className="flex-1">
                    <Text
                      className="text-[10px] uppercase tracking-wider"
                      style={{ color: colors.muted }}
                    >
                      Último cupom
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="pt-0.5 text-sm font-semibold text-foreground"
                    >
                      {lastPurchase ?? "—"}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            <View className="pt-6">
              <SectionTitle title="Tendência de gastos" />
            </View>
            <View className="pt-3">
              <PurchaseTrendCard summary={summary} />
            </View>

            <View className="pt-6">
              <SectionTitle title="Preços do histórico" />
              <Text className="pt-1 text-xs text-muted">
                Preço mais recente pago em cada item comprado.
              </Text>
            </View>

            {visiblePrices.length === 0 ? (
              <Text className="mt-3 rounded-2xl bg-card px-4 py-4 text-center text-xs text-muted">
                Não encontrei preços por unidade nos cupons importados.
              </Text>
            ) : (
              <View className="gap-2 pt-3">
                {visiblePrices.map((item) => (
                  <PriceHistoryRow key={item.key} item={item} />
                ))}
              </View>
            )}

            {priceHistory.length > visiblePrices.length ? (
              <Text className="px-1 pt-2 text-[11px] text-muted">
                Mostrando os {visiblePrices.length} itens comprados mais
                recentemente de {priceHistory.length}.
              </Text>
            ) : null}

            <View className="pt-6">
              <SectionTitle title="Cupons salvos" />
            </View>

            <View
              className="mt-3 overflow-hidden rounded-2xl"
              style={{ backgroundColor: colors.card }}
            >
              {recentReceipts.map((receipt, index) => (
                <View
                  key={receipt.accessKey}
                  className={`flex-row items-center gap-3 px-3 py-2.5 ${
                    index > 0 ? "border-t" : ""
                  }`}
                  style={
                    index > 0 ? { borderTopColor: colors.border } : undefined
                  }
                >
                  <View
                    className="size-8 items-center justify-center rounded-full"
                    style={{ backgroundColor: colors.tile }}
                  >
                    <Ionicons
                      name="receipt-outline"
                      size={15}
                      color={colors.accent}
                    />
                  </View>
                  <View className="min-w-0 flex-1">
                    <Text
                      numberOfLines={1}
                      className="text-sm font-medium text-foreground"
                    >
                      {receipt.merchant ?? "Cupom fiscal"}
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="pt-0.5 text-[11px] text-muted"
                    >
                      {receiptDate(receipt) ?? "Sem data"} ·{" "}
                      {receipt.items.length}{" "}
                      {receipt.items.length === 1 ? "item" : "itens"}
                    </Text>
                  </View>
                  <Text className="text-xs font-medium text-foreground">
                    {formatBRL(receipt.totalCents)}
                  </Text>
                </View>
              ))}
            </View>

            {receipts.length > recentReceipts.length ? (
              <Text className="px-1 pt-2 text-[11px] text-muted">
                Mostrando os {recentReceipts.length} cupons mais recentes de{" "}
                {receipts.length}.
              </Text>
            ) : null}

            <View className="pt-4">
              <Button
                title="Importar outro cupom"
                variant="secondary"
                onPress={() => router.push("/receipt-import")}
              />
            </View>

            <Text className="px-1 pt-3 text-[11px] text-muted">
              Tudo vem dos cupons salvos neste aparelho. Nenhum preço é estimado
              ou inventado.
            </Text>
          </>
        )}
      </View>
    </ScrollView>
  );
}
