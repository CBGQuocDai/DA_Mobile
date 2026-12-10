import { ApiError } from '@/shared/errors/ApiError';
import { apiClient } from '../config/apiClient';
import { toApiError } from '../config/apiError';

export const chapterAttachmentService = {
  async getPdf(bookId: string, chapterId: string, token: string | null, signal: AbortSignal) {
    if (!/^[1-9]\d*$/.test(bookId) || !/^[1-9]\d*$/.test(chapterId)) {
      throw new ApiError('Không tìm thấy chương cần xem.');
    }

    try {
      const { data } = await apiClient.get<ArrayBuffer>(`/books/${bookId}/chapters/${chapterId}/attachments`, {
        responseType: 'arraybuffer',
        signal,
        headers: { Accept: 'application/pdf, application/json', Authorization: token ? `Bearer ${token}` : '' },
      });
      const header = new Uint8Array(data).subarray(0, 5);
      if (String.fromCharCode(...header) !== '%PDF-') {
        throw new ApiError('Tệp trả về chưa phải PDF hợp lệ. Vui lòng thử lại.');
      }
      return data;
    } catch (error) {
      if (signal.aborted) throw error;
      const failure = toApiError(error);
      switch (failure.status) {
        case 404: throw new ApiError('Chương này chưa có tệp đính kèm.', 404);
        case 403: throw new ApiError('Mua sách để xem tệp đính kèm của chương này.', 403);
        case 401: throw new ApiError('Vui lòng đăng nhập lại để xem tệp đính kèm.', 401);
        default: throw failure;
      }
    }
  },
};
