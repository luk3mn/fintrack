import { useMemo, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { AppBottomSheet } from "@/components/ui/AppBottomSheet";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { formatBRL, parseBRLCents } from "@/lib/money";
import {
  SHOPPING_UNITS,
  formatQuantity,
  parseQuantity,
  type ShoppingItem,
  type ShoppingItemInput,
  type ShoppingUnit,
} from "@/lib/shoppingList";
import { useThemeColors } from "@/theme/tokens";

type Props = {
  /** Item being edited, or `null` when creating a new one. */
  item: ShoppingItem | null;
  onDismiss: () => void;
  onSave: (input: ShoppingItemInput) => void;
  onDelete: (id: string) => void;
};

export function ShoppingItemSheet({
  item,
  onDismiss,
  onSave,
  onDelete,
}: Props) {
  const colors = useThemeColors();
  // The parent remounts the sheet with a new key whenever it opens.
  const [name, setName] = useState(item?.name ?? "");
  const [quantity, setQuantity] = useState(
    item ? formatQuantity(item.quantity) : "1",
  );
  const [unit, setUnit] = useState<ShoppingUnit>(item?.unit ?? "un");
  const [price, setPrice] = useState(
    item?.unitPriceCents !== undefined
      ? formatBRL(item.unitPriceCents).replace("R$", "").trim()
      : "",
  );
  const [error, setError] = useState<string | undefined>();

  const parsedQuantity = parseQuantity(quantity);
  const parsedPrice = useMemo(() => {
    if (!price.trim()) return undefined;
    return parseBRLCents(price);
  }, [price]);

  const lineTotal =
    parsedQuantity !== undefined && parsedPrice !== undefined
      ? Math.round(parsedQuantity * parsedPrice)
      : undefined;

  const handleSave = () => {
    if (!name.trim()) {
      setError("Dê um nome ao item.");
      return;
    }
    if (parsedQuantity === undefined) {
      setError("Informe uma quantidade maior que zero.");
      return;
    }
    if (price.trim() && parsedPrice === undefined) {
      setError("Informe um preço válido.");
      return;
    }

    onSave({
      name: name.trim(),
      quantity: parsedQuantity,
      unit,
      unitPriceCents: parsedPrice,
    });
  };

  const handleDelete = () => {
    if (!item) return;

    Alert.alert("Remover item?", `${item.name} sairá da sua lista.`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Remover",
        style: "destructive",
        onPress: () => onDelete(item.id),
      },
    ]);
  };

  return (
    <AppBottomSheet
      visible
      onDismiss={onDismiss}
      title={item ? "Editar item" : "Novo item"}
      subtitle={
        item
          ? "Ajuste a quantidade ou o preço estimado."
          : "Inclua o que falta comprar."
      }
      contentPadding={16}
      footer={
        <View className="gap-1">
          <Button
            title={item ? "Salvar alterações" : "Adicionar à lista"}
            onPress={handleSave}
          />
          {item ? (
            <Pressable
              accessibilityRole="button"
              onPress={handleDelete}
              className="py-2 active:opacity-60"
            >
              <Text
                className="text-center text-sm font-medium"
                style={{ color: colors.danger }}
              >
                Remover item
              </Text>
            </Pressable>
          ) : null}
        </View>
      }
    >
      <View className="gap-5">
        <TextField
          label="Item"
          value={name}
          onChangeText={(value) => {
            setName(value);
            setError(undefined);
          }}
          placeholder="Ex.: Arroz"
          autoCapitalize="sentences"
          returnKeyType="next"
        />

        <View className="flex-row gap-3">
          <View className="w-28">
            <TextField
              label="Quantidade"
              value={quantity}
              onChangeText={(value) => {
                setQuantity(value);
                setError(undefined);
              }}
              placeholder="1"
              keyboardType="decimal-pad"
            />
          </View>
          <View className="min-w-0 flex-1">
            <TextField
              label="Preço por unidade"
              value={price}
              onChangeText={(value) => {
                setPrice(value);
                setError(undefined);
              }}
              placeholder="0,00"
              keyboardType="decimal-pad"
              returnKeyType="done"
            />
          </View>
        </View>

        <View className="gap-2">
          <Text className="text-xs font-medium" style={{ color: colors.muted }}>
            Unidade
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {SHOPPING_UNITS.map((option) => {
              const selected = option === unit;

              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setUnit(option)}
                  className={`rounded-full px-3 py-1.5 ${
                    selected
                      ? "bg-primary"
                      : "border border-border bg-card active:opacity-70"
                  }`}
                >
                  <Text
                    className={`text-xs ${
                      selected
                        ? "font-medium text-primary-foreground"
                        : "text-muted"
                    }`}
                  >
                    {option}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {lineTotal !== undefined ? (
          <Text className="-mt-2 text-xs" style={{ color: colors.muted }}>
            Total do item:{" "}
            <Text className="font-medium text-foreground">
              {formatBRL(lineTotal)}
            </Text>
          </Text>
        ) : (
          <Text className="-mt-2 text-xs" style={{ color: colors.muted }}>
            Sem preço, o item ainda não entra na estimativa.
          </Text>
        )}

        {error ? (
          <Text className="-mt-2 text-xs" style={{ color: colors.danger }}>
            {error}
          </Text>
        ) : null}
      </View>
    </AppBottomSheet>
  );
}
