import { skipToken, useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BOOK_ALREADY_OWNED, paymentService, type BookPayment } from '@/infrastructure/api/services/payment.service';
import type { BookDetailPreview } from '@/presentation/components/customer/bookDetail/bookDetail.types';
import { authStore } from '@/presentation/stores/auth.store';
import { ApiError } from '@/shared/errors/ApiError';
import { useCustomerAuth } from './useCustomerAuth';

const PAYMENT_POLL_INTERVAL_MS = 2500;

interface Checkout {
  token: string;
  order?: BookPayment;
  error?: string;
}

export function useBookPayment(
  book: BookDetailPreview,
  onLogin: () => void,
  confirmPurchase: (token: string) => Promise<void>,
) {
  const { isReady, user } = useCustomerAuth();
  const token = isReady && user ? authStore.getAccessToken() : null;
  const customerId = user?.id;
  const isFocused = useIsFocused();
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const creating = useRef<string | null>(null);
  const current = checkout?.token === token ? checkout : null;
  const pending = current?.order?.status === 'PENDING' ? current.order : undefined;
  const canCheck = isFocused && !book.purchased && pending && token && customerId;
  const status = useQuery({
    queryKey: ['book-payment', book.id, customerId, authStore.getSessionVersion(), pending?.id],
    queryFn: canCheck ? ({ signal }) => paymentService.getStatus(pending.id, book.id, customerId, token, signal) : skipToken,
    retry: false,
    gcTime: 0,
    refetchInterval: ({ state }) => {
      if (state.data?.status === 'PAID' ||
        (state.error instanceof ApiError && [401, 403, 404].includes(state.error.status ?? 0))) return false;
      return PAYMENT_POLL_INTERVAL_MS;
    },
  });
  const payment = status.data ?? current?.order;
  const isPaid = payment?.status === 'PAID';
  const canBuy = !book.isDemo && book.price !== null && Number.isFinite(book.price) && book.price > 0;

  useEffect(() => {
    if (isPaid && token) void confirmPurchase(token);
  }, [confirmPurchase, isPaid, token]);

  async function open() {
    if (!isReady || !canBuy || book.purchased) return;
    if (!token || !customerId) {
      onLogin();
      return;
    }
    if (authStore.getAccessToken() !== token) return;
    setOpenedFor(token);
    if (creating.current === token || current?.order) return;
    creating.current = token;
    setCheckout({ token });
    try {
      const order = await paymentService.create(book.id, customerId, token);
      if (authStore.getAccessToken() === token) setCheckout({ token, order });
    } catch (error) {
      if (authStore.getAccessToken() !== token) return;
      if (error instanceof ApiError && error.code === BOOK_ALREADY_OWNED) {
        await confirmPurchase(token);
        setOpenedFor((owner) => owner === token ? null : owner);
        setCheckout((entry) => entry?.token === token ? null : entry);
      } else {
        setCheckout({ token, error: error instanceof Error ? error.message : 'Không thể tải thông tin thanh toán.' });
      }
    } finally {
      if (creating.current === token) creating.current = null;
    }
  }

  return {
    canBuy,
    isOpen: Boolean(token && openedFor === token && isFocused),
    isCreating: Boolean(current && !current.order && !current.error),
    payment,
    error: current?.error,
    statusError: status.error?.message,
    isChecking: status.isFetching,
    open: () => { void open(); },
    close: () => setOpenedFor(null),
    check: () => { if (canCheck && !isPaid && !status.isFetching) void status.refetch(); },
  };
}
