import { ApiError } from '@/shared/errors/ApiError';
import type { ApiResponse, PageResponse } from '@/shared/types/api.types';
import { apiClient } from '../config/apiClient';
import { toApiError } from '../config/apiError';

export interface ReviewResponse {
  id: number;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string | null;
  verifiedPurchase: boolean;
}

export type ReviewSort = 'newest' | 'highest';

interface ReviewSummaryResponse {
  averageRating: number;
  totalReviews: number;
  distribution: Record<number, number>;
}

interface MyReviewResponse {
  hasReviewed: boolean;
  review?: ReviewResponse | null;
}

interface ReviewPageParams {
  page: number;
  size: number;
  rating?: number;
  sort: ReviewSort;
}

async function request<T>(send: () => Promise<{ data: ApiResponse<T> }>): Promise<T> {
  try {
    const { data } = await send();
    if (data?.code !== 2000 || data.data == null) {
      throw new ApiError(data?.message || 'Không thể tải đánh giá.', undefined, data?.code);
    }
    return data.data;
  } catch (error) {
    throw toApiError(error);
  }
}

export const reviewService = {
  getPage: (bookId: string, params: ReviewPageParams, signal: AbortSignal) =>
    request<PageResponse<ReviewResponse>>(() => apiClient.get(`/reviews/${bookId}/page`, {
      params, signal, headers: { Authorization: '' },
    })),

  getSummary: (bookId: string, signal: AbortSignal) =>
    request<ReviewSummaryResponse>(() => apiClient.get(`/reviews/${bookId}/summary`, {
      signal, headers: { Authorization: '' },
    })),

  getMine: (bookId: string, token: string, signal: AbortSignal) =>
    request<MyReviewResponse>(() => apiClient.get(`/reviews/${bookId}/me`, {
      signal, headers: { Authorization: `Bearer ${token}` },
    })),

  create: (bookId: string, rate: number, content: string, token: string) =>
    request<ReviewResponse>(() => apiClient.post('/reviews', { bookId: Number(bookId), rate, content }, {
      headers: { Authorization: `Bearer ${token}` },
    })),
};
