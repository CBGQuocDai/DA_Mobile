import type { ApiResponse, PageResponse } from '@/shared/types/api.types';
import type { CatalogBook, CatalogParams } from '@/shared/types/catalog.types';
import { ApiError } from '@/shared/errors/ApiError';
import { apiClient } from '../config/apiClient';
import { toApiError } from '../config/apiError';

export const catalogService = {
  /** Same public endpoint as FE's customerBookService.getBooks. */
  async getBooks(params: CatalogParams, signal?: AbortSignal): Promise<PageResponse<CatalogBook>> {
    const { data: response } = await apiClient.get<ApiResponse<PageResponse<CatalogBook>>>('/books/catalog', { params, signal });
    const page = response.data;
    if (response.code !== 2000 || !Array.isArray(page?.content)
      || !Number.isInteger(page.total) || page.total < 0
      || !Number.isInteger(page.totalPage) || page.totalPage < 0
      || !Number.isInteger(page.page) || page.page < 0
      || !Number.isInteger(page.pageSize) || page.pageSize < 1) {
      throw new Error('Không thể tải danh sách sách');
    }
    return page;
  },

  async getRelatedBooks(bookId: string, signal: AbortSignal): Promise<CatalogBook[]> {
    try {
      const { data } = await apiClient.get<ApiResponse<CatalogBook[]>>(`/books/${bookId}/recommendations`, {
        headers: { Authorization: '' }, signal,
      });
      if (data?.code !== 2000 || !Array.isArray(data.data)) {
        throw new ApiError('Không thể tải sách liên quan.', undefined, data?.code);
      }
      return data.data;
    } catch (error) {
      throw toApiError(error);
    }
  },
};
