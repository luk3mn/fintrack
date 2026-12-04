import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { formatBRL } from "@/lib/money";
import { summarizePurchaseHistory } from "@/lib/purchaseInsights";
import type { ShoppingItem, ShoppingItemInput } from "@/lib/shoppingList";
import { useThemeColors } from "@/theme/tokens";
import { PurchaseHistoryCard } from "../components/PurchaseHistoryCard";
import { ReceiptImportCard } from "../components/ReceiptImportCard";
import { ShoppingItemRow } from "../components/ShoppingItemRow";
import { ShoppingItemSheet } from "../components/ShoppingItemSheet";
import { useShoppingList } from "../hooks/useShoppingList";

const TOP_PADDING = 24;

export function ShoppingListScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    items,
    summary,
    estimate,
    receipts,
    suggestions,
    isReady,
    addItem,
    updateItem,
    quickAdd,
    removeItem,
    toggleItem,
    clearChecked,
    clearAll,
    resetToDefault,
  } = useShoppingList();

  const estimateByItem = useMemo(
    () => new Map(estimate.lines.map((line) => [line.itemId, line])),
    [estimate],
  );
  const purchaseSummary = useMemo(
    () => summarizePurchaseHistory(receipts),
    [receipts],
  );

  const [sheetOpen, setSheetOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [editing, setEditing] = useState<ShoppingItem | null>(null);

  const openCreate = () => {
    setEditing(null);
    setFormKey((key) => key + 1);
    setSheetOpen(true);
  };

  const openEdit = (item: ShoppingItem) => {
    setEditing(item);
    setFormKey((key) => key + 1);
    setSheetOpen(true);
  };

  const closeSheet = () => {
    setSheetOpen(false);
    setEditing(null);
  };

  const handleSave = (input: ShoppingItemInput) => {
    if (editing) {
      updateItem(editing.id, input);
    } else {
      addItem(input);
    }
    closeSheet();
  };

  const handleDelete = (id: string) => {
    removeItem(id);
    closeSheet();
  };

  const handleClearChecked = () => {
    Alert.alert(
      "Limpar comprados?",
      `${summary.checkedCount} ${
        summary.checkedCount === 1 ? "item sairá" : "itens sairão"
      } da lista.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Limpar",
          style: "destructive",
          onPress: clearChecked,
        },
      ],
    );
  };

  const handleClearAll = () => {
    Alert.alert(
      "Limpar a lista?",
      "Todos os itens serão removidos. Você pode restaurar a lista padrão depois.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Limpar",
          style: "destructive",
          onPress: clearAll,
        },
      ],
    );
  };

  if (!isReady) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color={colors.muted} />
      </View>
    );
  }

  const pricedRatio =
    estimate.itemCount > 0 ? estimate.pricedCount / estimate.itemCount : 0;
  const toBuyCount = summary.itemCount - summary.checkedCount;

  return (
    <>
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
              <Ionicons
                name="chevron-back"
                size={20}
                color={colors.foreground}
              />
            </Pressable>
            <View className="min-w-0 flex-1">
              <Text className="text-2xl font-semibold text-foreground">
                Lista de mercado
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Adicionar item"
              onPress={openCreate}
              className="size-10 items-center justify-center rounded-full bg-card active:opacity-70"
            >
              <Ionicons name="add" size={20} color={colors.foreground} />
            </Pressable>
          </View>

          <Text className="pt-2 text-xs text-muted">
            Monte a lista e estime o total antes de ir ao mercado.
          </Text>

          <View className="pt-4">
            <View
              className="rounded-3xl px-4 py-4"
              style={{ backgroundColor: colors.card }}
            >
              <View className="flex-row items-start justify-between">
                <View className="min-w-0 flex-1 pr-3">
                  <Text
                    className="text-[11px] font-medium uppercase tracking-wider"
                    style={{ color: colors.muted }}
                  >
                    Estimativa da lista
                  </Text>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    className="pt-1 text-2xl font-semibold text-foreground"
                  >
                    {formatBRL(estimate.totalCents)}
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
                    {summary.itemCount}{" "}
                    {summary.itemCount === 1 ? "item" : "itens"}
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
                    width: `${pricedRatio * 100}%`,
                    backgroundColor:
                      estimate.missingCount > 0 ? colors.warm : colors.primary,
                  }}
                />
              </View>

              <View className="flex-row items-center justify-between pt-2">
                <Text
                  numberOfLines={1}
                  className="flex-1 pr-2 text-xs"
                  style={{ color: colors.muted }}
                >
                  {estimate.pricedCount} de {estimate.itemCount} com preço
                  {estimate.receiptCount > 0
                    ? ` · ${estimate.receiptCount} do histórico`
                    : ""}
                </Text>
                <Text className="text-xs" style={{ color: colors.muted }}>
                  {summary.checkedCount} no carrinho
                </Text>
              </View>

              {estimate.missingCount > 0 ? (
                <Text
                  className="pt-2 text-[11px]"
                  style={{ color: colors.warm }}
                >
                  {estimate.missingCount}{" "}
                  {estimate.missingCount === 1 ? "item está" : "itens estão"}{" "}
                  sem preço. Informe o preço ou importe um cupom.
                </Text>
              ) : estimate.itemCount > 0 ? (
                <Text
                  className="pt-2 text-[11px]"
                  style={{ color: colors.muted }}
                >
                  {toBuyCount}{" "}
                  {toBuyCount === 1 ? "item falta" : "itens faltam"} comprar.
                </Text>
              ) : null}

              {estimate.receiptCount > 0 ? (
                <Text
                  className="pt-1 text-[11px]"
                  style={{ color: colors.muted }}
                >
                  O histórico preenche os itens sem preço informado.
                </Text>
              ) : null}
            </View>
          </View>

          <View className="pt-3">
            <ReceiptImportCard onPress={() => router.push("/receipt-import")} />
          </View>

          <View className="pt-2">
            <PurchaseHistoryCard
              receiptCount={receipts.length}
              averageBasketCents={purchaseSummary.averageBasketCents}
              onPress={() => router.push("/purchase-history")}
            />
          </View>

          {suggestions.length > 0 ? (
            <View className="pt-5">
              <SectionTitle title="Adicionar rápido" />
              <View className="flex-row flex-wrap gap-2 pt-3">
                {suggestions.map((suggestion) => (
                  <Pressable
                    key={suggestion.name}
                    accessibilityRole="button"
                    accessibilityLabel={`Adicionar ${suggestion.name}`}
                    onPress={() => quickAdd(suggestion.name, suggestion.unit)}
                    className="flex-row items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 active:opacity-70"
                  >
                    <Ionicons name="add" size={13} color={colors.accent} />
                    <Text className="text-xs text-muted">
                      {suggestion.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <View className="pt-6">
            <SectionTitle title="Sua lista" />
          </View>

          {items.length === 0 ? (
            <View className="mt-3 items-center rounded-3xl bg-card px-4 py-6">
              <View
                className="size-12 items-center justify-center rounded-full"
                style={{ backgroundColor: colors.tile }}
              >
                <Ionicons name="cart-outline" size={22} color={colors.accent} />
              </View>
              <Text className="pt-3 text-base font-semibold text-foreground">
                Sua lista está vazia
              </Text>
              <Text className="pt-1 text-center text-xs text-muted">
                Adicione os itens da próxima compra ou volte para a lista
                padrão.
              </Text>
              <View className="w-full gap-2 pt-4">
                <Button title="Adicionar item" onPress={openCreate} />
                <Button
                  title="Restaurar lista padrão"
                  variant="secondary"
                  onPress={resetToDefault}
                />
              </View>
            </View>
          ) : (
            <View className="gap-2 pt-3">
              {items.map((item) => (
                <ShoppingItemRow
                  key={item.id}
                  item={item}
                  estimate={estimateByItem.get(item.id)}
                  onToggle={() => toggleItem(item.id)}
                  onPress={() => openEdit(item)}
                />
              ))}
            </View>
          )}

          {items.length > 0 ? (
            <View className="gap-2 pt-4">
              <Button title="Adicionar item" onPress={openCreate} />
              {summary.checkedCount > 0 ? (
                <Button
                  title={`Limpar ${summary.checkedCount} ${
                    summary.checkedCount === 1 ? "comprado" : "comprados"
                  }`}
                  variant="secondary"
                  onPress={handleClearChecked}
                />
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={handleClearAll}
                className="items-center py-2 active:opacity-60"
              >
                <Text
                  className="text-xs font-medium"
                  style={{ color: colors.danger }}
                >
                  Limpar lista
                </Text>
              </Pressable>
            </View>
          ) : null}

          <Text className="px-1 pt-2 text-[11px] text-muted">
            A estimativa usa os preços que você informar. Importe cupons fiscais
            para usar os preços reais das suas compras.
          </Text>
        </View>
      </ScrollView>

      {sheetOpen ? (
        <ShoppingItemSheet
          key={formKey}
          item={editing}
          onDismiss={closeSheet}
          onSave={handleSave}
          onDelete={handleDelete}
        />
      ) : null}
    </>
  );
}
