import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { EMPTY_CHAPTER_CHAT_STATE } from '@/application/chapterChat/createChapterChat';
import { chapterChat } from '@/composition/chapterChat';
import { authStore } from '@/presentation/stores/auth.store';
import { useCustomerAuth } from './useCustomerAuth';

const noopSubscribe = () => () => {};
const emptySnapshot = () => EMPTY_CHAPTER_CHAT_STATE;
const toId = (value: string) => (/^[1-9]\d*$/.test(value) ? Number(value) : null);

/**
 * Hỏi đáp AI của một chương. Mỗi (sách, chương, phiên đăng nhập) có một controller riêng;
 * đổi chương hoặc đăng xuất sẽ dừng controller cũ và hủy request đang chạy.
 */
export function useChapterChat(bookId: string, chapterId: string) {
  const auth = useCustomerAuth();
  const token = auth.user ? authStore.getAccessToken() : null;
  const scope = useMemo(() => {
    const book = toId(bookId);
    const chapter = toId(chapterId);
    return book && chapter ? { bookId: book, chapterId: chapter } : null;
  }, [bookId, chapterId]);

  const controller = useMemo(
    () => (scope && token ? chapterChat.create(scope, token) : null),
    [scope, token],
  );
  const state = useSyncExternalStore(
    controller?.subscribe ?? noopSubscribe,
    controller?.getSnapshot ?? emptySnapshot,
    controller?.getSnapshot ?? emptySnapshot,
  );

  useEffect(() => {
    if (!controller) return;
    void controller.start();
    return () => controller.stop();
  }, [controller]);

  return {
    state,
    controller,
    isReady: auth.isReady,
    isSignedIn: Boolean(auth.user && token),
    /** Sách minh họa hoặc tham số sai thì không hỏi được. */
    isSupported: scope !== null,
  };
}
