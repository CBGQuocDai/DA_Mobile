import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/presentation/components/common/AppIcon";
import { BookDetailTabs } from "@/presentation/components/customer/bookDetail/BookDetailTabs";
import { BookIntroduction } from "@/presentation/components/customer/bookDetail/BookIntroduction";
import { BookOverview } from "@/presentation/components/customer/bookDetail/BookOverview";
import { BookPaymentModal } from "@/presentation/components/customer/bookDetail/BookPaymentModal";
import { BookReviews } from "@/presentation/components/customer/bookDetail/BookReviews";
import { ChapterList } from "@/presentation/components/customer/bookDetail/ChapterList";
import { RelatedBooks } from "@/presentation/components/customer/bookDetail/RelatedBooks";
import type {
  BookChapterPreview,
  BookDetailPreview,
  BookDetailSection,
} from "@/presentation/components/customer/bookDetail/bookDetail.types";
import { ChapterReaderModal } from "@/presentation/components/customer/player/ChapterReaderModal";
import { useBookDetailInteractions } from "@/presentation/hooks/customer/useBookDetailInteractions";
import { useBookPayment } from "@/presentation/hooks/customer/useBookPayment";
import { useCustomerBookDetail } from "@/presentation/hooks/customer/useCustomerBookDetail";
import { useBookReviews } from "@/presentation/hooks/customer/useBookReviews";
import { bookDetailRoute } from "@/presentation/utils/bookDetail.utils";
import { CustomerTheme as C } from "@/shared/constants/customerTheme.constants";

export function BookDetailPage() {
  const params = useLocalSearchParams();
  const first = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;
  const router = useRouter();
  const detail = useCustomerBookDetail(first(params.id) ?? "");
  if (!detail.book)
    return (
      <SafeAreaView style={styles.screen}>
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            padding: 24,
            gap: 20,
          }}
        >
          {detail.isLoading ? (
            <ActivityIndicator color={C.accent} />
          ) : (
            <>
              <Text accessibilityRole="alert" style={{ color: C.secondary }}>
                {detail.error || "Không tìm thấy sách."}
              </Text>
              <Pressable onPress={detail.retry}>
                <Text style={{ color: C.accent }}>Thử tải lại</Text>
              </Pressable>
            </>
          )}
          <Pressable
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/(tabs)")
            }
          >
            <Text style={{ color: C.accent }}>Quay lại</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  return <BookDetailContent key={`${detail.book.id}:${detail.customerId}`} book={detail.book} detail={detail} />;
}

function BookDetailContent({ book, detail }: { book: BookDetailPreview; detail: ReturnType<typeof useCustomerBookDetail> }) {
  const router = useRouter();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const anchors = useRef<Partial<Record<BookDetailSection, number>>>({});
  const tabHeight = useRef(53);
  const [section, setSection] = useState<BookDetailSection>("introduction");
  const [readingIndex, setReadingIndex] = useState<number | null>(null);
  const openLogin = () => router.push({
    pathname: "/(auth)/login",
    params: { returnTo: `/book/${book.id}` },
  });
  const checkout = useBookPayment(book, openLogin, detail.confirmPurchase);
  const playback = useBookDetailInteractions(book, checkout.open);
  const reviews = useBookReviews(book);
  const openReader = (chapter: BookChapterPreview, index: number) => {
    if (!(chapter.canPlay ?? chapter.isFree)) {
      checkout.open();
      return;
    }
    setReadingIndex(index);
  };
  const jumpTo = (target: BookDetailSection) => {
    Keyboard.dismiss();
    setSection(target);
    const y = anchors.current[target];
    if (y !== undefined)
      scroll.current?.scrollTo({
        y: Math.max(0, y - tabHeight.current),
        animated: true,
      });
  };
  const measure = (target: BookDetailSection, y: number) => {
    anchors.current[target] = y;
  };
  const trackSection = ({
    nativeEvent,
  }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    if (contentOffset.y + layoutMeasurement.height >= contentSize.height - 2) {
      setSection("related");
      return;
    }
    // Section headings have 28px of top padding below their measured wrapper.
    const y = contentOffset.y + tabHeight.current + 28;
    const current = (
      Object.entries(anchors.current) as [BookDetailSection, number][]
    )
      .filter(([, offset]) => offset <= y)
      .sort((a, b) => b[1] - a[1])[0];
    if (current) setSection(current[0]);
  };
  return (
    <SafeAreaView
      edges={playback.hasPlayer ? ["top", "left", "right"] : ["top", "left", "right", "bottom"]}
      style={styles.screen}
    >
      <StatusBar style="dark" />
      <View style={styles.toolbar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/(tabs)")
          }
          style={styles.toolbarButton}
        >
          <AppIcon name="chevronLeft" size={21} color={C.text} />
        </Pressable>
        <Text style={styles.toolbarTitle}>Chi tiết sách</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Về trang chủ"
          onPress={() => router.navigate("/(tabs)")}
          style={styles.toolbarButton}
        >
          <AppIcon name="home" size={21} color={C.text} />
        </Pressable>
      </View>
      <ScrollView
        ref={scroll}
        stickyHeaderIndices={[1]}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={trackSection}
        onMomentumScrollEnd={trackSection}
        onScrollEndDrag={trackSection}
      >
        <View style={styles.content}>
          <BookOverview
            book={book}
            isFavorite={playback.isFavorite}
            isFavoriteBusy={playback.isFavoriteBusy}
            isFavoriteDisabled={playback.isFavoriteDisabled}
            favoriteError={playback.favoriteError}
            onToggleFavorite={playback.toggleFavorite}
            onPreview={playback.startPreview}
            purchase={{
              canBuy: checkout.canBuy,
              pending: checkout.payment?.status === "PENDING",
              onBuy: checkout.open,
            }}
            onViewReviews={() => jumpTo("reviews")}
            averageRating={reviews.summary?.average}
            reviewCount={reviews.summary?.total}
          />
        </View>
        <View
          style={styles.tabs}
          onLayout={(event) => {
            tabHeight.current = event.nativeEvent.layout.height;
          }}
        >
          <BookDetailTabs selected={section} onSelect={jumpTo} />
        </View>
        <View
          style={styles.content}
          onLayout={(event) =>
            measure("introduction", event.nativeEvent.layout.y)
          }
        >
          <BookIntroduction description={book.description} tags={book.tags} />
        </View>
        <View
          style={styles.content}
          onLayout={(event) => measure("chapters", event.nativeEvent.layout.y)}
        >
          <ChapterList
            chapters={book.chapters}
            playback={playback}
            onRead={openReader}
          />
        </View>
        <View
          style={styles.content}
          onLayout={(event) => measure("reviews", event.nativeEvent.layout.y)}
        >
          <BookReviews
            state={reviews}
            onLogin={openLogin}
          />
        </View>
        <View
          style={styles.content}
          onLayout={(event) => measure("related", event.nativeEvent.layout.y)}
        >
          <RelatedBooks
            books={book.relatedBooks}
            loading={detail.isLoadingRelated}
            error={detail.relatedError}
            onRetry={detail.retryRelated}
            onSelect={(related) => router.push(bookDetailRoute(related))}
          />
        </View>
      </ScrollView>
      {readingIndex !== null && book.chapters[readingIndex] && (
        <ChapterReaderModal
          bookId={book.id}
          bookTitle={book.title}
          chapters={book.chapters}
          chapterIndex={readingIndex}
          onSelectChapter={setReadingIndex}
          onBuy={() => {
            setReadingIndex(null);
            checkout.open();
          }}
          onClose={() => setReadingIndex(null)}
        />
      )}
      {checkout.isOpen && <BookPaymentModal title={book.title} checkout={checkout} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.background },
  toolbar: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingTop: 4,
    paddingBottom: 8,
  },
  toolbarButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  toolbarTitle: { flex: 1, color: C.text, fontSize: 14, fontWeight: "700", textAlign: "center" },
  content: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 22,
  },
  tabs: {
    backgroundColor: C.background,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 18,
    zIndex: 5,
  },
});
