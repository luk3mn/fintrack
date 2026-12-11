import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { MonthPicker } from "@/features/overview/components/MonthPicker";
import { formatBRL } from "@/lib/money";
import type { PlanItem, PlanItemInput } from "@/lib/planning";
import { useThemeColors } from "@/theme/tokens";
import { PlanningCategoryRow } from "../components/PlanningCategoryRow";
import { PlanningChart } from "../components/PlanningChart";
import { PlanningItemRow } from "../components/PlanningItemRow";
import { PlanningItemSheet } from "../components/PlanningItemSheet";
import { PlanningSummaryCard } from "../components/PlanningSummaryCard";
import { usePlanning } from "../hooks/usePlanning";

const TOP_PADDING = 24;

export function PlanningScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    items,
    itemCount,
    plannedTotal,
    actualTotal,
    plannedToDate,
    remaining,
    ratio,
    paceRatio,
    projected,
    monthState,
    elapsedDays,
    monthName,
    monthLabel,
    dayRows,
    categoryRows,
    unplannedSpent,
    canGoPrev,
    canGoNext,
    goToPreviousMonth,
    goToNextMonth,
    createItem,
    updateItem,
    removeItem,
    isLoading,
    isError,
    isRefetching,
    refetch,
  } = usePlanning();

  const [formOpen, setFormOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [editing, setEditing] = useState<PlanItem | null>(null);

  const openCreate = () => {
    setEditing(null);
    setFormKey((key) => key + 1);
    setFormOpen(true);
  };

  const openEdit = (item: PlanItem) => {
    setEditing(item);
    setFormKey((key) => key + 1);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
  };

  const handleSave = (input: PlanItemInput) => {
    if (editing) updateItem(editing.id, input);
    else createItem(input);
    closeForm();
  };

  const handleDelete = (id: string) => {
    removeItem(id);
    closeForm();
  };

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color={colors.muted} />
      </View>
    );
  }

  if (isError) {
    return (
      <View
        className="flex-1 items-center justify-center gap-4 bg-background px-6"
        style={{ paddingTop: insets.top }}
      >
        <Text className="text-center text-base text-muted">
          Não foi possível carregar suas transações.
        </Text>
        <View className="w-full">
          <Button title="Tentar novamente" onPress={() => refetch()} />
        </View>
      </View>
    );
  }

  return (
    <>
      <ScrollView
        className="flex-1 bg-background"
        contentContainerStyle={{
          paddingTop: insets.top > 0 ? insets.top + 12 : TOP_PADDING,
          paddingBottom: insets.bottom + 40,
        }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void refetch();
            }}
            tintColor={colors.muted}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <View className="px-4">
          <View className="flex-row items-center gap-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Voltar"
              onPress={() => router.back()}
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
                Planejamento
              </Text>
              <Text className="pt-1 text-xs text-muted">
                Gastos fixos × gasto real, mês a mês
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Novo gasto fixo"
              onPress={openCreate}
              className="size-10 items-center justify-center rounded-full bg-card active:opacity-70"
            >
              <Ionicons name="add" size={20} color={colors.foreground} />
            </Pressable>
          </View>

          <View className="pt-3">
            <MonthPicker
              label={monthLabel}
              canGoPrev={canGoPrev}
              canGoNext={canGoNext}
              onPrev={goToPreviousMonth}
              onNext={goToNextMonth}
            />
          </View>

          {itemCount === 0 ? (
            <View className="mt-4 items-center rounded-3xl bg-card px-4 py-6">
              <View
                className="size-12 items-center justify-center rounded-full"
                style={{ backgroundColor: colors.tile }}
              >
                <Ionicons
                  name="calendar-outline"
                  size={22}
                  color={colors.accent}
                />
              </View>
              <Text className="pt-3 text-base font-semibold text-foreground">
                Defina seus gastos fixos
              </Text>
              <Text className="pt-1 text-center text-xs text-muted">
                Aluguel, almoço, internet... monte o plano uma vez e compare
                todo mês com o gasto real.
              </Text>
              <View className="w-full pt-4">
                <Button title="Adicionar gasto fixo" onPress={openCreate} />
              </View>
            </View>
          ) : (
            <>
              <View className="pt-4">
                <PlanningSummaryCard
                  plannedTotal={plannedTotal}
                  actualTotal={actualTotal}
                  plannedToDate={plannedToDate}
                  remaining={remaining}
                  ratio={ratio}
                  paceRatio={paceRatio}
                  projected={projected}
                  monthState={monthState}
                  elapsedDays={elapsedDays}
                />
              </View>

              <View className="pt-3">
                <PlanningChart
                  rows={dayRows}
                  monthLabel={monthName}
                  monthState={monthState}
                />
              </View>

              <View className="flex-row items-baseline justify-between pt-6">
                <SectionTitle title="Gastos fixos" />
                <Text className="text-xs text-muted">
                  {formatBRL(plannedTotal)}/mês
                </Text>
              </View>

              <View className="gap-2 pt-3">
                {items.map((item) => (
                  <PlanningItemRow
                    key={item.id}
                    item={item}
                    onPress={() => openEdit(item)}
                  />
                ))}
              </View>

              <View className="pt-4">
                <Button
                  title="Adicionar gasto fixo"
                  variant="secondary"
                  onPress={openCreate}
                />
              </View>

              {categoryRows.length > 0 ? (
                <>
                  <View className="pt-6">
                    <SectionTitle title="Planejado por categoria" />
                  </View>

                  <View className="gap-2 pt-3">
                    {categoryRows.map((row) => (
                      <PlanningCategoryRow key={row.key} row={row} />
                    ))}
                  </View>

                  {unplannedSpent > 0 ? (
                    <Text className="px-1 pt-3 text-[11px] text-muted">
                      {formatBRL(unplannedSpent)} gastos em categorias que não
                      estão no plano.
                    </Text>
                  ) : null}
                </>
              ) : null}

              <Text className="px-1 pt-4 text-[11px] text-muted">
                O plano se repete todo mês. Aplicações, resgates e
                transferências entre suas contas não entram como gasto.
              </Text>
            </>
          )}
        </View>
      </ScrollView>

      <PlanningItemSheet
        key={formKey}
        visible={formOpen}
        item={editing}
        onDismiss={closeForm}
        onSave={handleSave}
        onDelete={handleDelete}
      />
    </>
  );
}
