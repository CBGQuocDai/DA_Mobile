import { ApiError } from '@/shared/errors/ApiError';
import type { ApiResponse } from '@/shared/types/api.types';
import { apiClient } from '../config/apiClient';
import { toApiError } from '../config/apiError';

export interface BookPayment {
  id: number;
  bookId: number;
  customerId: number;
  amount: number;
  paymentCode: string;
  qrUrl?: string | null;
  status: 'PENDING' | 'PAID';
}

export const BOOK_ALREADY_OWNED = 4011;

async function requestPayment(
  send: () => Promise<{ data: ApiResponse<BookPayment> }>,
  bookId: string,
  customerId: string,
  paymentId?: number,
): Promise<BookPayment> {
  try {
    const { data } = await send();
    if (data?.code !== 2000) {
      throw new ApiError(data?.message || 'Không thể tải thông tin thanh toán.', undefined, data?.code);
    }
    const payment = data.data;
    if (!payment || !Number.isSafeInteger(payment.id) || payment.id < 1
      || (paymentId !== undefined && payment.id !== paymentId)
      || String(payment.bookId) !== bookId || String(payment.customerId) !== customerId
      || !Number.isFinite(payment.amount) || payment.amount <= 0
      || typeof payment.paymentCode !== 'string' || !payment.paymentCode.trim()
      || (payment.status !== 'PENDING' && payment.status !== 'PAID')
      || (payment.status === 'PENDING' && (typeof payment.qrUrl !== 'string' || !/^https:\/\/\S+$/.test(payment.qrUrl)))) {
      throw new ApiError('Thông tin thanh toán trả về chưa hợp lệ. Vui lòng thử lại.');
    }
    return payment;
  } catch (error) {
    throw toApiError(error);
  }
}

export const paymentService = {
  create(bookId: string, customerId: string, token: string) {
    return requestPayment(() => apiClient.post('/payments', { bookId: Number(bookId) }, {
      headers: { Authorization: `Bearer ${token}` },
    }), bookId, customerId);
  },
  getStatus(id: number, bookId: string, customerId: string, token: string, signal: AbortSignal) {
    return requestPayment(() => apiClient.get(`/payments/${id}`, {
      headers: { Authorization: `Bearer ${token}` }, signal,
    }), bookId, customerId, id);
  },
};
