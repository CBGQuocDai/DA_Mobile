import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { AccountScreen } from "@/presentation/components/customer/profile/AccountUi";
import { AppIcon } from "@/presentation/components/common/AppIcon";
import { BookCover } from "@/presentation/components/customer/book/BookCover";
import { SearchField } from "@/presentation/components/customer/search/SearchField";
import { SearchFeedback } from "@/presentation/components/customer/search/SearchFeedback";
import { useProfileSnapshot } from "@/presentation/hooks/customer/useCustomerProfile";
import { profileStore } from "@/presentation/stores/profile.store";
import { toFavoritePreview } from "@/presentation/mappers/favorite.mapper";
import { bookDetailRoute } from "@/presentation/utils/bookDetail.utils";
import { filterFavoriteBooks } from "@/shared/utils/favorites.utils";
import { CustomerTheme as C } from "@/shared/constants/customerTheme.constants";

export function PurchasedBooksPage() {
  const profile = useProfileSnapshot();
  return (
    <AccountScreen title="Sách đã mua" returnTo="/account/books" scroll={false}>
      <PurchasedList key={profile.sessionId} />
    </AccountScreen>
  );
}
function PurchasedList() {
  const profile = useProfileSnapshot();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  useFocusEffect(
    useCallback(() => {
      void profileStore.loadBooks();
    }, [profile.sessionId]),
  );
  const books = useMemo(
    () => filterFavoriteBooks(profile.books ?? [], query, order),
    [profile.books, query, order],
  );
  const hasList = profile.books !== null;
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.controls}>
        <SearchField
          value={query}
          onChange={setQuery}
          onSubmit={Keyboard.dismiss}
          placeholder="Tìm trong sách đã mua…"
          label="Tìm trong sách đã mua"
        />
        <View style={styles.heading}>
          <Text style={styles.count}>
            {hasList
              ? `${books.length}${query.trim() ? `/${profile.books?.length}` : ""} cuốn sách`
              : "Tủ sách của bạn"}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đổi thứ tự tên sách"
            onPress={() => setOrder(order === "asc" ? "desc" : "asc")}
            style={styles.sort}
          >
            <AppIcon name="list" size={17} color={C.secondary} />
            <Text style={styles.count}>
              Tên {order === "asc" ? "A–Z" : "Z–A"}
            </Text>
          </Pressable>
        </View>
      </View>
      <FlatList
        data={books}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshing={hasList && profile.isLoadingBooks}
        onRefresh={() => {
          void profileStore.loadBooks();
        }}
        ListHeaderComponent={
          hasList && profile.booksError ? (
            <SearchFeedback
              message={profile.booksError}
              action="Thử lại"
              onAction={() => {
                void profileStore.loadBooks();
              }}
            />
          ) : undefined
        }
        renderItem={({ item }) => {
          const preview = toFavoritePreview(item);
          const available = item.status === "PUBLISHED";
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Chi tiết sách ${item.title}`}
              accessibilityState={{ disabled: !available }}
              disabled={!available}
              onPress={() => router.push(bookDetailRoute(preview))}
              style={styles.book}
            >
              <BookCover book={preview} width={72} />
              <View style={styles.body}>
                <Text style={styles.title} numberOfLines={3}>
                  {item.title}
                </Text>
                {preview.author ? (
                  <Text style={styles.author}>{preview.author}</Text>
                ) : null}
                {/* <View style={styles.badge}>
                  <AppIcon name="check" color={C.accent} size={14} />
                  <Text style={styles.badgeText}>Đã mua</Text>
                </View> */}
                {/* <Text style={styles.link}>
                  {available ? "Xem sách  ›" : "Hiện không khả dụng"}
                </Text> */}
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          !hasList ? (
            <SearchFeedback
              loading={!profile.booksError}
              title={profile.booksError ? "Chưa tải được tủ sách" : undefined}
              message={profile.booksError || "Đang tải sách đã mua…"}
              action={profile.booksError ? "Thử lại" : undefined}
              onAction={() => {
                void profileStore.loadBooks();
              }}
            />
          ) : query.trim() && profile.books?.length ? (
            <SearchFeedback
              title="Không tìm thấy sách phù hợp"
              action="Xóa tìm kiếm"
              onAction={() => setQuery("")}
            />
          ) : (
            <SearchFeedback
              title="Tủ sách đang chờ bạn"
              message="Những cuốn sách bạn đã mua sẽ xuất hiện tại đây."
              action="Khám phá sách"
              onAction={() => router.navigate("/(tabs)/search")}
            />
          )
        }
      />
    </View>
  );
}
const styles = StyleSheet.create({
  controls: { padding: 22, gap: 12 },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  count: { color: C.secondary, fontSize: 12 },
  sort: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 8,
  },
  book: {
    flexDirection: "row",
    gap: 16,
    marginHorizontal: 22,
    marginBottom: 14,
    padding: 15,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
  },
  body: { flex: 1, minWidth: 0, gap: 8, justifyContent: "center" },
  title: { color: C.text, fontSize: 15, lineHeight: 23, fontWeight: "700" },
  author: { color: C.secondary, fontSize: 12 },
  badge: {
    flexDirection: "row",
    gap: 5,
    alignSelf: "flex-start",
    backgroundColor: C.accentLight,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  badgeText: { color: C.accent, fontSize: 11, fontWeight: "600" },
  link: { color: C.secondary, fontSize: 12, lineHeight: 18 },
});
