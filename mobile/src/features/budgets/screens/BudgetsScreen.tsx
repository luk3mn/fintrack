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
import { ShoppingListCard } from "@/features/shopping-list/components/ShoppingListCard";
import { useShoppingListSummary } from "@/features/shopping-list/hooks/useShoppingListSummary";
import type { Budget } from "@/lib/budgets";
import { useThemeColors } from "@/theme/tokens";
import type { Cents } from "@/types/domain";
import { BudgetCard } from "../components/BudgetCard";
import { BudgetFormSheet } from "../components/BudgetFormSheet";
import { BudgetSummaryCard } from "../components/BudgetSummaryCard";
import { useBudgets } from "../hooks/useBudgets";

const TOP_PADDING = 24;

export function BudgetsScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const shoppingSnapshot = useShoppingListSummary();
  const {
    progress,
    summary,
    monthLabel,
    canGoPrev,
    canGoNext,
    goToPreviousMonth,
    goToNextMonth,
    createBudget,
    updateBudget,
    removeBudget,
    isLoading,
    isError,
    isRefetching,
    refetch,
  } = useBudgets();

  const [formOpen, setFormOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [editing, setEditing] = useState<Budget | null>(null);

  const openCreate = () => {
    setEditing(null);
    setFormKey((key) => key + 1);
    setFormOpen(true);
  };

  const openEdit = (budget: Budget) => {
    setEditing(budget);
    setFormKey((key) => key + 1);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
  };

  const handleSave = (category: string, limitCents: Cents) => {
    if (editing) {
      updateBudget(editing.id, category, limitCents);
    } else {
      createBudget(category, limitCents);
    }
    closeForm();
  };

  const handleDelete = (id: string) => {
    removeBudget(id);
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

  const editingProgress = editing
    ? progress.find((row) => row.budget.id === editing.id)
    : undefined;
  const usedCategories = progress
    .filter((row) => row.budget.id !== editing?.id)
    .map((row) => row.budget.category);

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
                Orçamentos
              </Text>
              <Text className="pt-1 text-xs text-muted">
                Limites por categoria, mês a mês
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Novo orçamento"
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

          {progress.length === 0 ? (
            <View className="mt-4 items-center rounded-3xl bg-card px-4 py-6">
              <View
                className="size-12 items-center justify-center rounded-full"
                style={{ backgroundColor: colors.tile }}
              >
                <Ionicons
                  name="bar-chart-outline"
                  size={22}
                  color={colors.accent}
                />
              </View>
              <Text className="pt-3 text-base font-semibold text-foreground">
                Nenhum orçamento ainda
              </Text>
              <Text className="pt-1 text-center text-xs text-muted">
                Defina um limite por categoria para acompanhar o ritmo dos seus
                gastos.
              </Text>
              <View className="w-full pt-4">
                <Button title="Criar orçamento" onPress={openCreate} />
              </View>
            </View>
          ) : (
            <>
              <View className="pt-4">
                <BudgetSummaryCard summary={summary} />
              </View>

              <View className="pt-6">
                <SectionTitle title="Seus limites" />
              </View>

              <View className="gap-2 pt-3">
                {progress.map((row) => (
                  <BudgetCard
                    key={row.budget.id}
                    progress={row}
                    onPress={() => openEdit(row.budget)}
                  />
                ))}
              </View>

              <View className="pt-4">
                <Button
                  title="Novo orçamento"
                  variant="secondary"
                  onPress={openCreate}
                />
              </View>

              <Text className="px-1 pt-3 text-[11px] text-muted">
                Os limites se repetem todo mês. Aplicações, resgates e
                transferências entre suas contas não entram como gasto.
              </Text>
            </>
          )}

          <View className="pt-6">
            <SectionTitle title="Planejar compras" />
          </View>

          <View className="pt-3">
            <ShoppingListCard
              summary={shoppingSnapshot?.summary ?? null}
              estimate={shoppingSnapshot?.estimate ?? null}
              onPress={() => router.navigate("/shopping-list")}
            />
          </View>

          <Text className="px-1 pt-3 text-[11px] text-muted">
            Monte a lista do mercado e compare a estimativa com o limite de
            Mercado antes de sair de casa.
          </Text>
        </View>
      </ScrollView>

      <BudgetFormSheet
        key={formKey}
        visible={formOpen}
        budget={editing}
        spent={editingProgress?.spent ?? 0}
        usedCategories={usedCategories}
        onDismiss={closeForm}
        onSave={handleSave}
        onDelete={handleDelete}
      />
    </>
  );
}
