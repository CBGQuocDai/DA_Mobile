import { skipToken, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { reviewService, type ReviewResponse, type ReviewSort } from '@/infrastructure/api/services/review.service';
import type { BookDetailPreview, BookReviewPreview } from '@/presentation/components/customer/bookDetail/bookDetail.types';
import { authStore } from '@/presentation/stores/auth.store';
import { reviewSummary } from '@/presentation/utils/bookDetail.utils';
import { ApiError } from '@/shared/errors/ApiError';
import { useCustomerAuth } from './useCustomerAuth';

const PAGE_SIZE = 3;
const REVIEW_ALREADY_EXISTS = 4021;

function toBookReview(review: ReviewResponse): BookReviewPreview {
  return {
    id: String(review.id),
    name: review.userName,
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
    verifiedPurchase: review.verifiedPurchase,
  };
}

export function useBookReviews(book: BookDetailPreview) {
  const { id, isDemo, purchased } = book;
  const { isReady, user } = useCustomerAuth();
  const token = user ? authStore.getAccessToken() : null;
  const mineToken = !isDemo && isReady ? token : null;
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState(0);
  const [sort, setSort] = useState<ReviewSort>('newest');
  const [demoLimit, setDemoLimit] = useState(PAGE_SIZE);
  const [demoReview, setDemoReview] = useState<BookReviewPreview | null>(null);

  const summaryKey = ['book-reviews', id, 'summary'] as const;
  const pagesKey = ['book-reviews', id, 'pages'] as const;
  const mineKey = ['book-reviews', id, 'mine', user?.id] as const;
  const summaryQuery = useQuery({
    queryKey: summaryKey,
    enabled: !isDemo,
    queryFn: ({ signal }) => reviewService.getSummary(id, signal),
  });
  const pageQuery = useInfiniteQuery({
    queryKey: [...pagesKey, filter, sort],
    enabled: !isDemo,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => reviewService.getPage(id, {
      page: pageParam, size: PAGE_SIZE, rating: filter || undefined, sort,
    }, signal),
    getNextPageParam: (last) => last.page + 1 < last.totalPage ? last.page + 1 : undefined,
  });
  const mineQuery = useQuery({
    queryKey: mineKey,
    queryFn: mineToken ? ({ signal }) => reviewService.getMine(id, mineToken, signal) : skipToken,
    staleTime: 0,
  });

  const summary = summaryQuery.data;
  const reviewPage = pageQuery.data?.pages.at(-1);
  const reviews = new Map<string, BookReviewPreview>();
  for (const page of pageQuery.data?.pages ?? []) {
    for (const review of page.content) reviews.set(String(review.id), toBookReview(review));
  }

  function refreshPublicReviews() {
    void queryClient.invalidateQueries({ queryKey: summaryKey });
    void queryClient.invalidateQueries({ queryKey: pagesKey });
  }

  async function submit(rating: number, comment: string) {
    if (isDemo) {
      setDemoReview({
        id: 'demo-review', name: 'Bạn', rating, comment,
        createdAt: new Date().toISOString(), verifiedPurchase: false,
      });
      setDemoLimit(PAGE_SIZE);
    } else {
      if (!token || token !== authStore.getAccessToken()) {
        throw new ApiError('Vui lòng đăng nhập để gửi đánh giá.');
      }
      let review: ReviewResponse | null = null;
      try {
        review = await reviewService.create(id, rating, comment, token);
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== REVIEW_ALREADY_EXISTS) throw error;
      }
      await queryClient.cancelQueries({ queryKey: mineKey, exact: true });
      queryClient.setQueryData(mineKey, { hasReviewed: true, review });
      refreshPublicReviews();
      if (token !== authStore.getAccessToken()) return;
    }
    setFilter(0);
    setSort('newest');
  }

  const demoReviews = demoReview ? [demoReview, ...book.reviews] : book.reviews;
  const filteredDemo = isDemo ? demoReviews.filter((review) => !filter || review.rating === filter).sort((a, b) =>
    (sort === 'highest' ? b.rating - a.rating : 0) || Date.parse(b.createdAt ?? '') - Date.parse(a.createdAt ?? '')) : [];

  return {
    isDemo,
    filter,
    sort,
    setFilter: (value: number) => { setFilter(value); setDemoLimit(PAGE_SIZE); },
    setSort: (value: ReviewSort) => { setSort(value); setDemoLimit(PAGE_SIZE); },
    summary: isDemo ? reviewSummary(demoReviews) : summary && {
      average: summary.averageRating,
      total: summary.totalReviews,
      distribution: [5, 4, 3, 2, 1].map((rating) => ({ rating, count: summary.distribution[rating] ?? 0 })),
    },
    summaryError: isDemo ? null : summaryQuery.error?.message,
    retrySummary: () => { void summaryQuery.refetch(); },
    items: isDemo ? filteredDemo.slice(0, demoLimit) : Array.from(reviews.values()),
    total: isDemo ? filteredDemo.length : reviewPage?.total,
    listLoading: !isDemo && pageQuery.isPending,
    listFetching: !isDemo && pageQuery.isFetching,
    listError: isDemo ? null : pageQuery.error?.message,
    hasMore: isDemo ? demoLimit < filteredDemo.length : pageQuery.hasNextPage,
    loadMore: () => {
      if (isDemo) setDemoLimit((limit) => limit + PAGE_SIZE);
      else if (!pageQuery.isFetching && pageQuery.hasNextPage) void pageQuery.fetchNextPage();
    },
    retryList: () => {
      if (pageQuery.isFetchNextPageError) void pageQuery.fetchNextPage();
      else void pageQuery.refetch();
    },
    isReady,
    customerId: user?.id,
    purchased,
    mineLoading: Boolean(mineToken) && mineQuery.isPending,
    mineError: mineQuery.error?.message,
    retryMine: () => { if (mineToken) void mineQuery.refetch(); },
    hasReviewed: isDemo ? Boolean(demoReview) : mineQuery.data?.hasReviewed === true,
    submit,
  };
}
