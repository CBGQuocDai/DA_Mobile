import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { mapPlaybackDetails } from '@/application/player/playback.mapper';
import { catalogService } from '@/infrastructure/api/services/catalog.service';
import { playbackService } from '@/infrastructure/api/services/playback.service';
import { createBookDetailPreview } from '@/presentation/components/customer/bookDetail/bookDetail.mock';
import type { BookDetailPreview } from '@/presentation/components/customer/bookDetail/bookDetail.types';
import { toBookPreview } from '@/presentation/mappers/catalog.mapper';
import { authStore } from '@/presentation/stores/auth.store';
import type { PlaybackDetails } from '@/shared/types/listening.types';
import { useCustomerAuth } from './useCustomerAuth';

export function useCustomerBookDetail(id: string) {
  const auth = useCustomerAuth();
  const customerId = auth.user?.id ?? 'guest';
  const token = auth.user ? authStore.getAccessToken() : null;
  const isDemo = !/^[1-9]\d*$/.test(id);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['book-playback', id, customerId],
    enabled: !isDemo && auth.isReady,
    queryFn: ({ signal }) => playbackService.getDetails(id, token, signal),
    staleTime: 0,
    gcTime: 0, // Signed audio URLs are fetched again when opening the player.
    retry: false,
  });
  const recommendations = useQuery({
    queryKey: ['book-recommendations', id],
    enabled: !isDemo && query.isSuccess,
    queryFn: ({ signal }) => catalogService.getRelatedBooks(id, signal),
    select: (books) => books.map(toBookPreview),
  });
  const confirmPurchase = useCallback(async (confirmedToken: string) => {
    if (confirmedToken !== token || confirmedToken !== authStore.getAccessToken()) return;
    const queryKey = ['book-playback', id, customerId];
    await queryClient.cancelQueries({ queryKey, exact: true });
    if (confirmedToken !== authStore.getAccessToken()) return;
    queryClient.setQueryData<PlaybackDetails>(queryKey, (details) => details && { ...details, purchased: true });
  }, [customerId, id, queryClient, token]);

  let book: BookDetailPreview | null = isDemo ? createBookDetailPreview(id) : null;
  if (query.data) {
    const { overview } = query.data;
    book = {
      ...toBookPreview(overview.book),
      chapters: mapPlaybackDetails(query.data).chapters,
      narrator: overview.book.voice?.name || overview.book.voice?.voiceName || 'Giọng đọc của sách',
      tags: (overview.book.categories ?? []).map(({ category }) => category.name),
      purchased: query.data.purchased,
      reviews: [],
      relatedBooks: recommendations.data ?? [],
    };
  }
  return {
    book,
    customerId,
    confirmPurchase,
    isLoading: !isDemo && (!auth.isReady || query.isPending),
    error: query.error?.message ?? null,
    retry: () => { void query.refetch(); },
    isLoadingRelated: !isDemo && recommendations.isPending,
    relatedError: recommendations.error?.message,
    retryRelated: () => { void recommendations.refetch(); },
  };
}
