import type { ProfileRepository } from '@/application/profile/profile.ports';
import { ApiError } from '@/shared/errors/ApiError';
import type { ApiResponse } from '@/shared/types/api.types';
import type { CustomerProfileResponse, CustomerUser } from '@/shared/types/auth.types';
import type { AvatarUpload } from '@/shared/types/profile.types';
import type { CatalogBook } from '@/shared/types/catalog.types';
import { apiClient } from '../config/apiClient';
import { toApiError } from '../config/apiError';

const config = (token: string, signal: AbortSignal) => ({ signal, headers: { Authorization: `Bearer ${token}` } });
const profile = (data: CustomerProfileResponse): CustomerUser => {
  if (!data || !Number.isInteger(data.id) || data.id < 1 || typeof data.fullName !== 'string' || !data.fullName.trim()) throw new ApiError('Thông tin tài khoản trả về chưa hợp lệ. Vui lòng tải lại.');
  return { id: String(data.id), email: data.email ?? '', fullName: data.fullName.trim(), avatarUrl: data.avatarUrl || undefined };
};
async function request<T>(send: () => Promise<{ data: ApiResponse<T> }>) {
  try {
    const { data } = await send();
    if (data.code !== 2000) throw new ApiError(data.message || 'Yêu cầu không thành công.', undefined, data.code);
    return data.data;
  } catch (error) { throw toApiError(error); }
}

// Inject only the raw storage transport for integration tests; never use the API client here.
export function createCustomerProfileService(uploadFetch: typeof globalThis.fetch = globalThis.fetch): ProfileRepository {
  return {
    async updateName(fullName, token, signal) {
      return profile(await request<CustomerProfileResponse>(() => apiClient.put('/customer/profile', { fullName }, config(token, signal))));
    },
    async changePassword(oldPassword, newPassword, token, signal) {
      await request(() => apiClient.post('/customer/profile/change-password', { oldPassword, newPassword }, config(token, signal)));
    },
    async signAvatar(image, token, signal) {
      const data = await request<AvatarUpload>(() => apiClient.post('/uploads/customer/sign-url', { type: 'IMAGE', fileName: image.fileName, size: image.size }, config(token, signal)));
      if (!data?.uploadUrl || !data.filePath || !data.headers || Object.values(data.headers).some((value) => typeof value !== 'string')) throw new ApiError('Chưa chuẩn bị được ảnh. Vui lòng thử lại.');
      // API credentials must never follow a signed storage URL.
      if (Object.keys(data.headers).some((key) => key.toLowerCase() === 'authorization')) throw new ApiError('Không thể tải ảnh với cấu hình hiện tại.');
      return data;
    },
    async uploadAvatar(upload, image, signal) {
      const abort = new AbortController();
      const cancel = () => abort.abort();
      signal.addEventListener('abort', cancel);
      if (signal.aborted) abort.abort();
      const timeout = setTimeout(cancel, 60_000);
      try {
        const response = await uploadFetch(upload.uploadUrl, { method: 'PUT', headers: upload.headers, body: image.body, signal: abort.signal, credentials: 'omit' });
        if (!response.ok) throw new Error('Upload failed');
      } catch { throw new ApiError('Chưa tải được ảnh. Vui lòng kiểm tra kết nối và thử lại.'); }
      finally { clearTimeout(timeout); signal.removeEventListener('abort', cancel); }
    },
    async commitAvatar(avatarPath, token, signal) {
      return profile(await request<CustomerProfileResponse>(() => apiClient.put('/customer/profile/avatar', { avatarPath }, config(token, signal))));
    },
    async purchasedBooks(token, signal) {
      const books = await request<CatalogBook[]>(() => apiClient.get('/customer/books', config(token, signal)));
      if (!Array.isArray(books) || books.some((book) => !Number.isInteger(book?.id) || book.id < 1 || typeof book.title !== 'string' || !book.title.trim() || !['PUBLISHED', 'UNPUBLISHED', 'PROCESSING', 'FAILED'].includes(book.status))) throw new ApiError('Danh sách sách đã mua chưa hợp lệ. Vui lòng thử lại.');
      return books;
    },
  };
}
