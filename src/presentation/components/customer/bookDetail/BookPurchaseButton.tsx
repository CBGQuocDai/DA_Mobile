import { Pressable, StyleSheet, Text } from "react-native";

import { formatBookPrice } from "@/presentation/utils/bookDetail.utils";
import { CustomerTheme as C } from "@/shared/constants/customerTheme.constants";

export function BookPurchaseButton({ price, canBuy, pending, onBuy }: {
  price: number | null;
  canBuy: boolean;
  pending: boolean;
  onBuy: () => void;
}) {
  const title = !canBuy ? "Chưa mở bán" : pending ? "Xem mã QR" : "Mua sách";
  const displayPrice = canBuy && !pending ? formatBookPrice(price) : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={displayPrice ? `${title}, ${displayPrice}` : title}
      disabled={!canBuy}
      onPress={onBuy}
      style={({ pressed }) => [styles.button, pressed && styles.pressed, !canBuy && styles.unavailable]}
    >
      <Text style={[styles.label, !canBuy && styles.unavailableLabel]}>{title}</Text>
      {displayPrice && <Text style={styles.price}>{displayPrice}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flex: 1,
    minWidth: 0,
    minHeight: 51,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.accent,
    backgroundColor: C.accentLight,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { color: C.accent, fontSize: 13, fontWeight: "700", textAlign: "center" },
  price: { color: C.accentDark, fontSize: 11, marginTop: 2 },
  pressed: { opacity: 0.7 },
  unavailable: { backgroundColor: C.surface, borderColor: C.border },
  unavailableLabel: { color: C.secondary },
});
