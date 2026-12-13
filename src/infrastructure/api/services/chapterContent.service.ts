import { ApiError } from '@/shared/errors/ApiError';
import type { ApiResponse } from '@/shared/types/api.types';
import { apiClient } from '../config/apiClient';
import { toApiError } from '../config/apiError';

/** Lấy nội dung JSON để đọc của chương (ảnh đã được backend gắn URL ký tạm). */
export const chapterContentService = {
  async getContent(bookId: string, chapterId: string, signal?: AbortSignal): Promise<string> {
    if (!/^[1-9]\d*$/.test(bookId) || !/^[1-9]\d*$/.test(chapterId)) {
      throw new ApiError('Không tìm thấy chương cần đọc.', 404);
    }

    try {
      const { data } = await apiClient.get<ApiResponse<string>>(
        `/books/${bookId}/chapters/${chapterId}/content`,
        { signal },
      );
      return typeof data?.data === 'string' ? data.data : '';
    } catch (error) {
      if (signal?.aborted) throw error;
      const failure = toApiError(error);
      switch (failure.status) {
        case 404:
          throw new ApiError('Không tìm thấy nội dung chương này.', 404);
        case 403:
          throw new ApiError('Mua sách để đọc chương này.', 403);
        case 401:
          throw new ApiError('Vui lòng đăng nhập lại để đọc chương này.', 401);
        default:
          throw failure;
      }
    }
  },
};

