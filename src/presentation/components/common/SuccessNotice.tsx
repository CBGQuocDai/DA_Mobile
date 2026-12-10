import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { AppIcon } from "@/presentation/components/common/AppIcon";
import { CustomerTheme as C } from "@/shared/constants/customerTheme.constants";

/** Banner thông báo thao tác thành công dùng chung trên mobile. */
export function SuccessNotice({
  message,
  style,
}: {
  message: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[styles.notice, style]}
      accessibilityLiveRegion="polite"
    >
      <AppIcon name="check" size={18} color={C.success} />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    backgroundColor: C.successLight,
    borderWidth: 1,
    borderColor: C.successBorder,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 12,
    gap: 9,
    flexDirection: "row",
    alignItems: "center",
  },
  text: {
    flex: 1,
    color: C.successDark,
    fontSize: 12,
    lineHeight: 20,
  },
});
