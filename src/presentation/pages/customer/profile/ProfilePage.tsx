import { useRouter } from "expo-router";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import {
  AppIcon,
  type AppIconName,
} from "@/presentation/components/common/AppIcon";
import { UserAvatar } from "@/presentation/components/customer/layout/UserAvatar";
import {
  AccountButton,
  AccountFeedback,
  AccountGuest,
  accountStyles,
} from "@/presentation/components/customer/profile/AccountUi";
import { SearchFeedback } from "@/presentation/components/customer/search/SearchFeedback";
import { useCustomerAuth } from "@/presentation/hooks/customer/useCustomerAuth";
import {
  useAccountAction,
  useAccountSummary,
} from "@/presentation/hooks/customer/useCustomerProfile";
import { useFavoritesSnapshot } from "@/presentation/hooks/customer/useFavoriteBooks";
import { CustomerTheme as C } from "@/shared/constants/customerTheme.constants";

export function ProfilePage() {
  const router = useRouter();
  const auth = useCustomerAuth();
  const { profile, refreshing, error, reload } = useAccountSummary();
  const favorites = useFavoritesSnapshot();
  const action = useAccountAction(profile.sessionId);
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.screen}>
      <StatusBar style="dark" />
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>
          Cá nhân
        </Text>
      </View>
      {!auth.isReady ? (
        <SearchFeedback loading message="Đang kiểm tra tài khoản…" />
      ) : !auth.user ? (
        <AccountGuest />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                void reload();
              }}
              tintColor={C.accent}
              colors={[C.accent]}
            />
          }
        >
          <View style={styles.identity}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Chỉnh sửa ảnh đại diện"
              onPress={() => router.push("/account/edit")}
              style={styles.avatar}
            >
              <UserAvatar user={auth.user} size={88} />
              <View style={styles.camera}>
                <AppIcon name="camera" size={15} color="#FFFFFF" />
              </View>
            </Pressable>
            <Text style={styles.name}>{auth.user.fullName}</Text>
            <Text selectable style={styles.email}>
              {auth.user.email}
            </Text>
            {/* <View style={styles.badge}>
              <Text style={styles.badgeText}>Độc giả</Text>
            </View> */}
          </View>
          <AccountFeedback error={error || action.error || auth.error} />
          {(error || auth.error) && (
            <AccountButton
              title="Tải lại thông tin"
              secondary
              onPress={() => {
                void reload();
              }}
              busy={refreshing}
            />
          )}
          <View style={styles.stats}>
            <Stat
              label="Sách yêu thích"
              icon="heartFilled"
              value={favorites.error ? null : favorites.books?.length}
              loading={favorites.isLoading && favorites.books === null}
              onPress={() => router.navigate("/(tabs)/favorites")}
            />
            <Stat
              label="Sách đã mua"
              icon="books"
              value={profile.booksError ? null : profile.books?.length}
              loading={profile.isLoadingBooks && profile.books === null}
              onPress={() => router.push("/account/books")}
            />
          </View>
          {(favorites.error || profile.booksError) && (
            <Text style={accountStyles.description}>
              Chưa cập nhật được số sách. Kéo xuống để thử lại.
            </Text>
          )}
          <View style={styles.menu}>
            <MenuItem
              icon="edit"
              title="Thông tin cá nhân"
              description="Họ tên và ảnh đại diện"
              onPress={() => router.push("/account/edit")}
            />
            <MenuItem
              icon="books"
              title="Sách đã mua"
              description="Những cuốn sách trong tủ của bạn"
              onPress={() => router.push("/account/books")}
            />
            <MenuItem
              icon="lock"
              title="Đổi mật khẩu"
              description="Bảo vệ tài khoản của bạn"
              onPress={() => router.push("/account/password")}
              last
            />
          </View>
          <AccountButton
            title="Đăng xuất"
            secondary
            busy={action.busy}
            onPress={() => {
              void action.run(auth.logout);
            }}
          />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
function Stat({
  label,
  value,
  loading,
  icon,
  onPress,
}: {
  label: string;
  value?: number | null;
  loading: boolean;
  icon: AppIconName;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${loading ? "đang tải" : (value ?? "chưa tải được")}`}
      style={styles.stat}
    >
      <AppIcon name={icon} color={C.accent} size={23} />
      {loading ? (
        <ActivityIndicator color={C.accent} style={{ height: 32 }} />
      ) : (
        <Text style={styles.count}>{value ?? "—"}</Text>
      )}
      <Text style={styles.statLabel}>{label}</Text>
    </Pressable>
  );
}
function MenuItem({
  icon,
  title,
  description,
  onPress,
  last,
}: {
  icon: AppIconName;
  title: string;
  description: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuItem,
        !last && styles.menuBorder,
        pressed && { backgroundColor: C.surface },
      ]}
    >
      <View style={styles.menuIcon}>
        <AppIcon name={icon} size={22} color={C.accent} />
      </View>
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={styles.menuTitle}>{title}</Text>
        <Text style={styles.menuDescription}>{description}</Text>
      </View>
      <AppIcon name="chevronRight" size={18} color={C.secondary} />
    </Pressable>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.background },
  heading: { paddingHorizontal: 22, paddingTop: 16, paddingBottom: 18, gap: 7 },
  title: { fontSize: 29, fontWeight: "800", color: C.text },
  subtitle: { color: C.secondary, fontSize: 13 },
  content: {
    paddingHorizontal: 22,
    paddingBottom: 28,
    gap: 20,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  identity: {
    padding: 24,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#FCE0E7",
    backgroundColor: "#FFFBFC",
    alignItems: "center",
    gap: 9,
  },
  avatar: { marginBottom: 5 },
  camera: {
    position: "absolute",
    right: -2,
    bottom: 0,
    backgroundColor: C.accent,
    borderRadius: 16,
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
  name: {
    fontSize: 23,
    lineHeight: 31,
    fontWeight: "800",
    color: C.text,
    textAlign: "center",
  },
  email: { fontSize: 13, color: C.secondary, textAlign: "center" },
  badge: {
    paddingVertical: 5,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: C.accentLight,
    marginTop: 3,
  },
  badgeText: { color: C.accent, fontSize: 11, fontWeight: "600" },
  stats: { flexDirection: "row", gap: 14 },
  stat: {
    flex: 1,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 20,
    paddingVertical: 18,
    alignItems: "center",
    gap: 9,
  },
  count: { fontSize: 26, fontWeight: "800", color: C.text, height: 32 },
  statLabel: { color: C.secondary, fontSize: 12 },
  menu: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 20,
    overflow: "hidden",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    gap: 13,
  },
  menuBorder: { borderBottomWidth: 1, borderBottomColor: C.border },
  menuIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: C.accentLight,
    alignItems: "center",
    justifyContent: "center",
  },
  menuTitle: { color: C.text, fontWeight: "700", fontSize: 14 },
  menuDescription: { color: C.secondary, fontSize: 11, lineHeight: 17 },
});
