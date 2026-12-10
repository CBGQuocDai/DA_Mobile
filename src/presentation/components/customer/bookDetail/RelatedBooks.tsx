import { ScrollView, StyleSheet } from "react-native";
import { BookCard } from "@/presentation/components/customer/book/BookCard";
import type { BookPreview } from "@/presentation/components/customer/book/book.types";
import { SearchFeedback } from "@/presentation/components/customer/search/SearchFeedback";
import { DetailSection } from "./DetailSection";

export function RelatedBooks({
  books,
  loading,
  error,
  onRetry,
  onSelect,
}: {
  books: BookPreview[];
  loading: boolean;
  error?: string;
  onRetry: () => void;
  onSelect: (book: BookPreview) => void;
}) {
  return (
    <DetailSection title="Sách liên quan">
      {loading ? (
        <SearchFeedback loading message="Đang tải sách liên quan…" />
      ) : error && !books.length ? (
        <SearchFeedback message={error} action="Thử lại" onAction={onRetry} />
      ) : !books.length ? (
        <SearchFeedback message="Chưa có sách liên quan." />
      ) : <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.books}
      >
        {books.map((book) => (
          <BookCard
            key={book.id}
            book={book}
            width={143}
            onPress={() => onSelect(book)}
          />
        ))}
      </ScrollView>}
    </DetailSection>
  );
}
const styles = StyleSheet.create({
  books: { gap: 17, paddingBottom: 10 },
});
