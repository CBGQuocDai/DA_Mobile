import { useEffect } from "react";
import { useRouter } from "expo-router";
import type {
  BookChapterPreview,
  BookDetailPreview,
} from "@/presentation/components/customer/bookDetail/bookDetail.types";
import { playerRoute, toPlayerBook } from "@/presentation/utils/player.utils";
import { authStore } from "@/presentation/stores/auth.store";
import { playerStore } from "@/presentation/stores/player.store";
import { usePlayer } from "./usePlayer";
import { useBookFavorite } from "./useBookFavorite";

export function useBookDetailInteractions(book: BookDetailPreview, onBuy: () => void) {
  const router = useRouter();
  const player = usePlayer();
  const favorite = useBookFavorite(book.id, book.isDemo);
  const activeChapter = player.book?.id === book.id ? player.chapter : null;
  const token = authStore.getAccessToken();
  useEffect(() => {
    if (book.purchased && token && player.book?.id === book.id && player.chapters.some((chapter) => !chapter.canPlay)) {
      playerStore.unlockPurchasedBook(book.id, token);
    }
  }, [book.id, book.purchased, player.book?.id, player.chapters, token]);

  const selectChapter = (chapter: BookChapterPreview) => {
    if (!(chapter.canPlay ?? chapter.isFree)) {
      onBuy();
      return;
    }
    const selectedBook = toPlayerBook(book);
    void player.open(book.id, chapter.id, true, selectedBook);
    router.push(playerRoute(selectedBook, chapter.id));
  };

  return {
    isFavorite: favorite.isFavorite,
    isFavoriteBusy: favorite.isBusy,
    isFavoriteDisabled: favorite.isDisabled,
    favoriteError: favorite.error,
    activeChapter,
    isPlaying: Boolean(activeChapter && player.isPlaying),
    hasPlayer: Boolean(player.chapter),
    toggleFavorite: favorite.toggle,
    selectChapter,
    startPreview: () => {
      const selectedBook = toPlayerBook(book);
      void player.open(book.id, "resume", true, selectedBook);
      router.push(playerRoute(selectedBook, "resume"));
    },
  };
}
