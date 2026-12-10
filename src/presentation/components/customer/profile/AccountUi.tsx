import type { ReactNode } from "react";
import { Link, useRouter } from "expo-router";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { AppIcon } from "@/presentation/components/common/AppIcon";
import { SuccessNotice } from "@/presentation/components/common/SuccessNotice";
import { SearchFeedback } from "@/presentation/components/customer/search/SearchFeedback";
import { useCustomerAuth } from "@/presentation/hooks/customer/useCustomerAuth";
import { CustomerTheme as C } from "@/shared/constants/customerTheme.constants";

export function AccountButton({
  title,
  onPress,
  busy,
  disabled,
  secondary = false,
}: {
  title: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityRole="button"
      accessibilityState={{
        disabled: Boolean(busy || disabled),
        busy: Boolean(busy),
      }}
      style={[
        accountStyles.button,
        secondary && accountStyles.secondary,
        (busy || disabled) && { opacity: 0.55 },
      ]}
    >
      {busy && <ActivityIndicator color={secondary ? C.accent : "#FFFFFF"} />}
      <Text
        style={[accountStyles.buttonText, secondary && { color: C.accent }]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function AccountFeedback({
  error,
  notice,
}: {
  error?: string | null;
  notice?: string | null;
}) {
  return (
    <>
      {error && (
        <Text accessibilityRole="alert" style={accountStyles.error}>
          {error}
        </Text>
      )}
      {notice && <SuccessNotice message={notice} />}
    </>
  );
}
export function AccountGuest({ returnTo = "/profile" }: { returnTo?: string }) {
  const auth = useCustomerAuth();
  return (
    <View style={accountStyles.guest}>
      <View style={accountStyles.guestIcon}>
        <AppIcon name="user" size={38} color={C.accent} />
      </View>
      <Text style={accountStyles.guestTitle}>Không gian của bạn</Text>
      <Text style={accountStyles.description}>
        Đăng nhập để quản lý tài khoản và tìm lại những cuốn sách của riêng bạn.
      </Text>
      <AccountFeedback error={auth.error} />
      {auth.error && (
        <AccountButton
          title="Thử tải phiên lại"
          secondary
          onPress={() => {
            void auth.restoreSession();
          }}
        />
      )}
      <Link href={{ pathname: "/(auth)/login", params: { returnTo } }} asChild>
        <Pressable accessibilityRole="link" style={accountStyles.button}>
          <Text style={accountStyles.buttonText}>Đăng nhập</Text>
        </Pressable>
      </Link>
      <Link
        href={{ pathname: "/(auth)/register", params: { returnTo } }}
        asChild
      >
        <Pressable
          accessibilityRole="link"
          style={StyleSheet.flatten([accountStyles.button, accountStyles.secondary])}
        >
          <Text style={[accountStyles.buttonText, { color: C.accent }]}>
            Tạo tài khoản
          </Text>
        </Pressable>
      </Link>
    </View>
  );
}
export function AccountScreen({
  title,
  returnTo,
  children,
  scroll = true,
}: {
  title: string;
  returnTo: string;
  children: ReactNode;
  scroll?: boolean;
}) {
  const router = useRouter();
  const auth = useCustomerAuth();
  return (
    <SafeAreaView
      edges={["top", "left", "right", "bottom"]}
      style={accountStyles.screen}
    >
      <StatusBar style="dark" />
      <View style={accountStyles.toolbar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          style={accountStyles.back}
          onPress={() =>
            router.canGoBack()
              ? router.back()
              : router.replace("/(tabs)/profile")
          }
        >
          <AppIcon name="chevronLeft" size={22} />
        </Pressable>
        <Text accessibilityRole="header" style={accountStyles.toolbarTitle}>
          {title}
        </Text>
        <View style={{ width: 44 }} />
      </View>
      {!auth.isReady ? (
        <SearchFeedback loading message="Đang kiểm tra tài khoản…" />
      ) : !auth.user ? (
        <AccountGuest returnTo={returnTo} />
      ) : scroll ? (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={accountStyles.formContent}
          >
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      ) : (
        children
      )}
    </SafeAreaView>
  );
}
export const accountStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.background },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  back: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  toolbarTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    color: C.text,
    fontWeight: "700",
  },
  formContent: {
    padding: 22,
    paddingBottom: 40,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    gap: 22,
  },
  card: {
    backgroundColor: C.background,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    padding: 20,
    gap: 20,
  },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: C.text },
  description: { fontSize: 13, lineHeight: 22, color: C.secondary },
  button: {
    minHeight: 50,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 13,
    backgroundColor: C.accent,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },
  secondary: { backgroundColor: C.accentLight },
  buttonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  error: { color: C.accentDark, fontSize: 13, lineHeight: 21 },
  guest: {
    padding: 26,
    gap: 15,
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
    marginVertical: "auto",
  },
  guestIcon: {
    backgroundColor: C.accentLight,
    padding: 20,
    borderRadius: 26,
    alignSelf: "flex-start",
  },
  guestTitle: { fontSize: 25, fontWeight: "800", color: C.text },
});
